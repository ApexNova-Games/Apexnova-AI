import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  BarChart3,
  Check,
  CheckCircle2,
  Copy,
  Edit3,
  ExternalLink,
  Eye,
  Film,
  Globe,
  Heart,
  Image as ImageIcon,
  LayoutDashboard,
  Loader2,
  MessageCircle,
  Palette,
  Play,
  Plus,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  Trophy,
  Upload,
  Users,
  Video,
  X,
} from 'lucide-react';
import {
  createCreatorChannelApi,
  deletePublishedCreationApi,
  fetchStudioModerationStatusApi,
  publishCreationApi,
  updateCreatorChannelApi,
  updatePublishedCreationApi,
  uploadMediaFileApi,
  type CreatorChannelItem,
  type PublishedCreationItem,
  type StudioCreationKind,
  type StudioModerationStatus,
} from '../../lib/aiClient';
import { apiUrl } from '../../lib/apiBase';
import {
  deletePublishedPageApi,
  fetchMyPublishedPagesApi,
  sanitizeSlugInput,
  publishCustomPageApi,
  type PublishedPageItem,
  type PublishedPageKind,
} from '../../lib/publishClient';
import {
  TUBE_BANNER_PRESETS,
  TUBE_CATEGORIES,
  TUBE_EMOJIS,
  TUBE_TROPHY_TIERS,
  formatCompactCount,
  formatFileSize,
  formatRelativeTime,
  getCardFallbackGradient,
  getChannelAvatar,
  kindLabel,
} from './tubeTypes';
import { broadcastTubeSync, subscribeTubeSync } from './tubeSync';
import { TubeRewardsView } from './TubeRewardsView';

export type TubeStudioTab =
  | 'dashboard'
  | 'content'
  | 'upload'
  | 'links'
  | 'customize'
  | 'trophies';

interface TubeStudioViewProps {
  initialTab?: TubeStudioTab;
  idToken: string | null;
  displayName?: string;
  userUid: string | null;
  myChannels: CreatorChannelItem[];
  myCreations: PublishedCreationItem[];
  editingItem?: PublishedCreationItem | null;
  onClearEditingItem?: () => void;
  onTabChange: (tab: TubeStudioTab) => void;
  onBackToTube: () => void;
  onBackToAI: () => void;
  onWatchVideo: (videoId: string) => void;
  onOpenChannel: (handle: string) => void;
  onRefreshData: () => Promise<void>;
  onOpenPublishUrlModal: (opts: {
    title: string;
    description: string;
    kind: PublishedPageKind;
    mediaUrl?: string | null;
    htmlContent?: string | null;
    thumbnailUrl?: string | null;
    linkedCreationId?: string | null;
  }) => void;
  onRequireSignIn: () => void;
  onNotify: (msg: string) => void;
}

const STUDIO_NAV: Array<{
  id: TubeStudioTab;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'content', label: 'Content', icon: Video },
  { id: 'upload', label: 'Upload Video', icon: Upload },
  { id: 'links', label: 'Published Links', icon: Globe },
  { id: 'customize', label: 'Customization', icon: Palette },
  { id: 'trophies', label: 'Gifts & Rewards', icon: Trophy },
];

const UPLOAD_CATEGORIES = TUBE_CATEGORIES.filter((c) => c !== 'All' && c !== 'Trending');

const MAX_UPLOAD_BYTES = 150 * 1024 * 1024;

export const TubeStudioView: React.FC<TubeStudioViewProps> = ({
  initialTab = 'dashboard',
  idToken,
  displayName,
  myChannels,
  myCreations,
  editingItem,
  onClearEditingItem,
  onTabChange,
  onBackToTube,
  onBackToAI,
  onWatchVideo,
  onOpenChannel,
  onRefreshData,
  onOpenPublishUrlModal,
  onRequireSignIn,
  onNotify,
}) => {
  const [tab, setTab] = useState<TubeStudioTab>(initialTab);
  const [moderation, setModeration] = useState<StudioModerationStatus | null>(null);
  const [publishedLinks, setPublishedLinks] = useState<PublishedPageItem[]>([]);
  const [loadingLinks, setLoadingLinks] = useState(false);

  // Upload form state
  const [uploadFile, setUploadFile] = useState<File | null>(null);
  const [uploadProgress, setUploadProgress] = useState<number>(0);
  const [isUploadingMedia, setIsUploadingMedia] = useState(false);
  const [uploadedMedia, setUploadedMedia] = useState<{
    url: string;
    mimeType: string;
    fileName: string;
    sizeBytes: number;
  } | null>(null);
  const uploadAbortRef = useRef<AbortController | null>(null);
  const [dragOver, setDragOver] = useState(false);

  const [thumbFile, setThumbFile] = useState<File | null>(null);
  const [thumbUploading, setThumbUploading] = useState(false);
  const [thumbnailUrl, setThumbnailUrl] = useState<string | null>(null);

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState<string>(UPLOAD_CATEGORIES[0] || 'Videos & Cinema');
  const [kind, setKind] = useState<StudioCreationKind>('video');
  const [tagsInput, setTagsInput] = useState('');
  const [promptText, setPromptText] = useState('');
  const [selectedChannelId, setSelectedChannelId] = useState<string>(myChannels[0]?.id || '');
  const [customSlug, setCustomSlug] = useState('');
  const [madeOutsideApex, setMadeOutsideApex] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

  // Inline create channel inside Upload tab
  const [showInlineChannel, setShowInlineChannel] = useState(false);
  const [newChName, setNewChName] = useState('');
  const [newChHandle, setNewChHandle] = useState('');
  const [newChBio, setNewChBio] = useState('');
  const [newChEmoji, setNewChEmoji] = useState(TUBE_EMOJIS[0]);
  const [newChBanner, setNewChBanner] = useState(TUBE_BANNER_PRESETS[0].id);
  const [savingChannel, setSavingChannel] = useState(false);

  // Customization tab editing channel
  const [editingChannelId, setEditingChannelId] = useState<string | null>(null);
  const [editChName, setEditChName] = useState('');
  const [editChHandle, setEditChHandle] = useState('');
  const [editChBio, setEditChBio] = useState('');
  const [editChEmoji, setEditChEmoji] = useState('⚡');
  const [editChBanner, setEditChBanner] = useState(TUBE_BANNER_PRESETS[0].id);
  const [editChAvatarUrl, setEditChAvatarUrl] = useState<string | null>(null);
  const [editChBannerUrl, setEditChBannerUrl] = useState<string | null>(null);
  const [uploadingChAvatar, setUploadingChAvatar] = useState(false);
  const [uploadingChBanner, setUploadingChBanner] = useState(false);

  // Content manager state
  const [contentFilter, setContentFilter] = useState<'all' | 'live' | 'draft'>('all');
  const [deleteConfirmId, setDeleteConfirmId] = useState<string | null>(null);
  const [deleteLinkSlug, setDeleteLinkSlug] = useState<string | null>(null);
  const [copiedSlug, setCopiedSlug] = useState<string | null>(null);

  // Edit creation modal state
  const [modalEditItem, setModalEditItem] = useState<PublishedCreationItem | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editDesc, setEditDesc] = useState('');
  const [editCat, setEditCat] = useState('Videos & Cinema');
  const [editTags, setEditTags] = useState('');
  const [editKind, setEditKind] = useState<StudioCreationKind>('video');
  const [editIsDraft, setEditIsDraft] = useState(false);
  const [editThumbUrl, setEditThumbUrl] = useState<string | null>(null);
  const [editMediaUrl, setEditMediaUrl] = useState<string | null>(null);
  const [editMediaMime, setEditMediaMime] = useState<string | null>(null);
  const [editMediaName, setEditMediaName] = useState<string | null>(null);
  const [editMediaSize, setEditMediaSize] = useState<number | null>(null);
  const [savingEdit, setSavingEdit] = useState(false);
  const [uploadingReplaceMedia, setUploadingReplaceMedia] = useState(false);
  const [replaceProgress, setReplaceProgress] = useState(0);

  // Standalone publish-new-page form inside Published Links tab
  const [showNewLinkComposer, setShowNewLinkComposer] = useState(false);
  const [newLinkSlug, setNewLinkSlug] = useState('');
  const [newLinkTitle, setNewLinkTitle] = useState('');
  const [newLinkDesc, setNewLinkDesc] = useState('');
  const [newLinkKind, setNewLinkKind] = useState<PublishedPageKind>('website');
  const [newLinkHtml, setNewLinkHtml] = useState(
    '<!DOCTYPE html>\n<html lang="en">\n<head>\n  <meta charset="UTF-8" />\n  <meta name="viewport" content="width=device-width, initial-scale=1.0" />\n  <title>My ApexNova Page</title>\n  <style>\n    body { font-family: system-ui, sans-serif; background: #050914; color: #f1f5f3; display: grid; place-items: center; min-height: 100vh; margin: 0; text-align: center; }\n    h1 { color: #68A2FF; }\n  </style>\n</head>\n<body>\n  <main>\n    <h1>Hello from ApexNova!</h1>\n    <p>Edit this HTML or paste any game/app to publish live.</p>\n  </main>\n</body>\n</html>'
  );
  const [newLinkMediaUrl, setNewLinkMediaUrl] = useState('');
  const [savingNewLink, setSavingNewLink] = useState(false);

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  useEffect(() => {
    if (!selectedChannelId && myChannels[0]?.id) {
      setSelectedChannelId(myChannels[0].id);
    }
  }, [myChannels, selectedChannelId]);

  useEffect(() => {
    if (editingItem) {
      openEditModal(editingItem);
      onClearEditingItem?.();
    }
  }, [editingItem]);

  useEffect(() => {
    if (!idToken) return;
    fetchStudioModerationStatusApi(idToken)
      .then((res) => setModeration(res))
      .catch(() => undefined);
    loadPublishedLinks();
  }, [idToken]);

  useEffect(() => {
    if (!idToken) return;
    return subscribeTubeSync((ev) => {
      if (!ev || ev.reason === 'publish_url' || ev.reason === 'upload') {
        void loadPublishedLinks();
      }
    });
  }, [idToken]);

  const loadPublishedLinks = async () => {
    if (!idToken) return;
    setLoadingLinks(true);
    try {
      const links = await fetchMyPublishedPagesApi(idToken);
      setPublishedLinks(links);
    } catch {
      // ignore silently
    } finally {
      setLoadingLinks(false);
    }
  };

  const selectTab = (next: TubeStudioTab) => {
    setTab(next);
    onTabChange(next);
    if (next === 'links') loadPublishedLinks();
  };

  const stats = useMemo(() => {
    const views = myCreations.reduce((sum, c) => sum + (c.viewsCount || 0), 0);
    const likes = myCreations.reduce((sum, c) => sum + (c.likesCount || 0), 0);
    const comments = myCreations.reduce((sum, c) => sum + (c.commentsJson?.length || 0), 0);
    const subscribers = myChannels.reduce((sum, ch) => sum + (ch.followersCount || 0), 0);
    const drafts = myCreations.filter((c) => c.moderationStatus === 'draft').length;
    const live = myCreations.length - drafts;
    const topVideo = [...myCreations].sort((a, b) => (b.viewsCount || 0) - (a.viewsCount || 0))[0] || null;
    const recentComments = myCreations
      .flatMap((c) =>
        (c.commentsJson || []).map((cm) => ({
          ...cm,
          videoId: c.id,
          videoTitle: c.title,
        }))
      )
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
      .slice(0, 6);
    return { views, likes, comments, subscribers, drafts, live, topVideo, recentComments };
  }, [myCreations, myChannels]);

  const filteredCreations = useMemo(() => {
    if (contentFilter === 'live') return myCreations.filter((c) => c.moderationStatus !== 'draft');
    if (contentFilter === 'draft') return myCreations.filter((c) => c.moderationStatus === 'draft');
    return myCreations;
  }, [myCreations, contentFilter]);

  const openEditModal = (item: PublishedCreationItem) => {
    setModalEditItem(item);
    setEditTitle(item.title);
    setEditDesc(item.description || '');
    setEditCat(item.category || 'Videos & Cinema');
    setEditTags((item.tagsJson || []).join(', '));
    setEditKind(item.kind);
    setEditIsDraft(item.moderationStatus === 'draft');
    setEditThumbUrl(item.thumbnailUrl || null);
    setEditMediaUrl(item.mediaUrl || null);
    setEditMediaMime(item.mediaMimeType || null);
    setEditMediaName(item.mediaFileName || null);
    setEditMediaSize(item.mediaSizeBytes || null);
  };

  const handleSelectUploadFile = async (file: File) => {
    if (!idToken) {
      onRequireSignIn();
      return;
    }
    if (file.size > MAX_UPLOAD_BYTES) {
      setUploadError('File exceeds the 150 MB upload limit.');
      return;
    }
    setUploadError(null);
    setUploadFile(file);
    if (!title.trim()) {
      setTitle(file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').slice(0, 120));
    }
    if (file.type.startsWith('video/')) setKind('video');
    else if (file.type.startsWith('audio/')) setKind('audio');
    else if (file.type.startsWith('image/')) setKind('image');

    const controller = new AbortController();
    uploadAbortRef.current = controller;
    setIsUploadingMedia(true);
    setUploadProgress(1);
    try {
      const res = await uploadMediaFileApi(idToken, file, {
        signal: controller.signal,
        onProgress: (p) => setUploadProgress(p.percent),
      });
      setUploadedMedia({
        url: res.url,
        mimeType: res.mimeType || file.type,
        fileName: res.originalName || file.name,
        sizeBytes: res.sizeBytes || file.size,
      });
      setUploadProgress(100);
      onNotify(`Uploaded ${file.name} (${formatFileSize(file.size)})`);
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Upload failed.');
      setUploadedMedia(null);
      setUploadFile(null);
    } finally {
      setIsUploadingMedia(false);
      uploadAbortRef.current = null;
    }
  };

  const handleSelectThumb = async (file: File, target: 'upload' | 'edit') => {
    if (!idToken) {
      onRequireSignIn();
      return;
    }
    if (!file.type.startsWith('image/')) {
      onNotify('Please select an image file for the thumbnail.');
      return;
    }
    setThumbFile(file);
    setThumbUploading(true);
    try {
      const res = await uploadMediaFileApi(idToken, file);
      if (target === 'upload') setThumbnailUrl(res.url);
      else setEditThumbUrl(res.url);
      onNotify('Thumbnail uploaded.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Thumbnail upload failed.');
    } finally {
      setThumbUploading(false);
    }
  };

  const handleCreateChannel = async (e: React.FormEvent, openInCustomize = false) => {
    e.preventDefault();
    if (!idToken) {
      onRequireSignIn();
      return;
    }
    if (newChName.trim().length < 2) {
      onNotify('Channel name must be at least 2 characters.');
      return;
    }
    setSavingChannel(true);
    try {
      const ch = await createCreatorChannelApi({
        idToken,
        name: newChName.trim(),
        handle: newChHandle.trim() || undefined,
        bio: newChBio.trim() || undefined,
        avatarEmoji: newChEmoji,
        bannerGradient: newChBanner,
      });
      setSelectedChannelId(ch.id);
      setNewChName('');
      setNewChHandle('');
      setNewChBio('');
      setShowInlineChannel(false);
      await onRefreshData();
      broadcastTubeSync('channel');
      onNotify(`Created channel @${ch.handle}`);
      if (openInCustomize) {
        startEditChannel(ch);
      }
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not create channel.');
    } finally {
      setSavingChannel(false);
    }
  };

  const startEditChannel = (ch: CreatorChannelItem) => {
    setEditingChannelId(ch.id);
    setEditChName(ch.name);
    setEditChHandle(ch.handle);
    setEditChBio(ch.bio || '');
    setEditChEmoji(ch.avatarEmoji || '⚡');
    setEditChBanner(ch.bannerGradient || TUBE_BANNER_PRESETS[0].id);
    setEditChAvatarUrl(getChannelAvatar(ch));
    setEditChBannerUrl(ch.bannerUrl || null);
  };

  const handleSaveChannelEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!idToken || !editingChannelId) return;
    setSavingChannel(true);
    try {
      const updated = await updateCreatorChannelApi({
        idToken,
        channelId: editingChannelId,
        name: editChName.trim(),
        handle: editChHandle.trim(),
        bio: editChBio.trim(),
        avatarEmoji: editChEmoji,
        bannerGradient: editChBanner,
        avatarUrl: editChAvatarUrl,
        iconUrl: editChAvatarUrl,
        bannerUrl: editChBannerUrl,
      });
      await onRefreshData();
      broadcastTubeSync('channel');
      setEditingChannelId(null);
      onNotify(`Updated channel @${updated.handle}`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not save channel.');
    } finally {
      setSavingChannel(false);
    }
  };

  const handlePublishUpload = async (asDraft: boolean) => {
    if (!idToken) {
      onRequireSignIn();
      return;
    }
    if (!selectedChannelId) {
      setUploadError('Create or select a channel first.');
      setShowInlineChannel(true);
      return;
    }
    if (title.trim().length < 2) {
      setUploadError('Please enter a title.');
      return;
    }
    if (isUploadingMedia) {
      setUploadError('Wait for the file upload to finish before publishing.');
      return;
    }
    setPublishing(true);
    setUploadError(null);
    try {
      const tags = tagsInput
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean)
        .slice(0, 12);
      const created = await publishCreationApi({
        idToken,
        channelId: selectedChannelId,
        kind,
        title: title.trim(),
        description: description.trim(),
        category,
        tags,
        mediaUrl: uploadedMedia?.url || null,
        mediaMimeType: uploadedMedia?.mimeType || null,
        mediaFileName: uploadedMedia?.fileName || null,
        mediaSizeBytes: uploadedMedia?.sizeBytes || null,
        thumbnailUrl,
        promptText: promptText.trim() || null,
        madeOutsideApex,
        isDraft: asDraft,
      });

      const cleanSlug = sanitizeSlugInput(customSlug);
      if (!asDraft && cleanSlug.length >= 3) {
        try {
          const pageKind: PublishedPageKind =
            kind === 'other' ? 'document' : (kind as PublishedPageKind);
          await publishCustomPageApi({
            idToken,
            displayName,
            slug: cleanSlug,
            title: title.trim(),
            description: description.trim(),
            kind: pageKind,
            mediaUrl: uploadedMedia?.url || null,
            thumbnailUrl,
            linkedCreationId: created.id,
            isPublished: true,
          });
          onNotify(`Published live to /tube and /${cleanSlug}!`);
        } catch (slugErr) {
          onNotify(
            `Uploaded to Tube, but custom URL skipped: ${slugErr instanceof Error ? slugErr.message : 'unavailable'}`
          );
        }
      } else {
        onNotify(asDraft ? 'Saved as draft in Tube Studio.' : 'Published live to ApexNova Tube!');
      }

      // Reset form
      setTitle('');
      setDescription('');
      setTagsInput('');
      setPromptText('');
      setCustomSlug('');
      setUploadFile(null);
      setUploadedMedia(null);
      setUploadProgress(0);
      setThumbFile(null);
      setThumbnailUrl(null);
      setMadeOutsideApex(false);

      await onRefreshData();
      broadcastTubeSync('upload');
      await loadPublishedLinks();
      selectTab('content');
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Could not publish creation.');
    } finally {
      setPublishing(false);
    }
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!idToken || !modalEditItem) return;
    setSavingEdit(true);
    try {
      await updatePublishedCreationApi({
        idToken,
        creationId: modalEditItem.id,
        title: editTitle.trim(),
        description: editDesc.trim(),
        category: editCat,
        tags: editTags
          .split(',')
          .map((t) => t.trim())
          .filter(Boolean)
          .slice(0, 12),
        kind: editKind,
        isDraft: editIsDraft,
        thumbnailUrl: editThumbUrl,
        mediaUrl: editMediaUrl,
        mediaMimeType: editMediaMime,
        mediaFileName: editMediaName,
        mediaSizeBytes: editMediaSize,
      });
      await onRefreshData();
      broadcastTubeSync('edit');
      setModalEditItem(null);
      onNotify('Video details updated.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not save edits.');
    } finally {
      setSavingEdit(false);
    }
  };

  const handleReplaceMediaInEdit = async (file: File) => {
    if (!idToken) return;
    if (file.size > MAX_UPLOAD_BYTES) {
      onNotify('Replacement file exceeds the 150 MB limit.');
      return;
    }
    setUploadingReplaceMedia(true);
    setReplaceProgress(1);
    try {
      const res = await uploadMediaFileApi(idToken, file, {
        onProgress: (p) => setReplaceProgress(p.percent),
      });
      setEditMediaUrl(res.url);
      setEditMediaMime(res.mimeType || file.type);
      setEditMediaName(res.originalName || file.name);
      setEditMediaSize(res.sizeBytes || file.size);
      onNotify('Replacement file uploaded. Click Save Changes to apply.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not upload replacement file.');
    } finally {
      setUploadingReplaceMedia(false);
    }
  };

  const handleDeleteCreation = async (id: string) => {
    if (!idToken) return;
    try {
      await deletePublishedCreationApi(idToken, id);
      setDeleteConfirmId(null);
      await onRefreshData();
      broadcastTubeSync('delete');
      onNotify('Deleted from ApexNova Tube.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not delete item.');
    }
  };

  const handleToggleDraftLive = async (item: PublishedCreationItem) => {
    if (!idToken) return;
    const nextDraft = item.moderationStatus !== 'draft';
    try {
      await updatePublishedCreationApi({
        idToken,
        creationId: item.id,
        isDraft: nextDraft,
      });
      await onRefreshData();
      broadcastTubeSync('edit');
      onNotify(nextDraft ? 'Moved to drafts.' : 'Published live on ApexNova Tube!');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not update visibility.');
    }
  };

  const handleCreateStandaloneLink = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!idToken) {
      onRequireSignIn();
      return;
    }
    const clean = sanitizeSlugInput(newLinkSlug);
    if (clean.length < 3) {
      onNotify('Choose a slug with at least 3 letters, numbers, or hyphens.');
      return;
    }
    setSavingNewLink(true);
    try {
      const page = await publishCustomPageApi({
        idToken,
        displayName,
        slug: clean,
        title: newLinkTitle.trim() || clean,
        description: newLinkDesc.trim(),
        kind: newLinkKind,
        htmlContent: newLinkKind === 'website' || newLinkKind === 'game' ? newLinkHtml : null,
        mediaUrl:
          newLinkKind !== 'website' && newLinkKind !== 'game'
            ? newLinkMediaUrl.trim() || null
            : null,
        isPublished: true,
      });
      setShowNewLinkComposer(false);
      setNewLinkSlug('');
      setNewLinkTitle('');
      setNewLinkDesc('');
      setNewLinkMediaUrl('');
      await loadPublishedLinks();
      broadcastTubeSync('publish_url');
      onNotify(`Published live at /${page.slug}!`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not publish custom link.');
    } finally {
      setSavingNewLink(false);
    }
  };

  const handleDeleteLink = async (slug: string) => {
    if (!idToken) return;
    try {
      await deletePublishedPageApi(idToken, slug);
      setDeleteLinkSlug(null);
      await loadPublishedLinks();
      broadcastTubeSync('publish_url');
      onNotify(`Removed /${slug}.`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not delete link.');
    }
  };

  const origin =
    typeof window !== 'undefined' ? window.location.origin : 'https://apexnova-ai.ai.studio';

  if (!idToken) {
    return (
      <div className="max-w-xl mx-auto py-16 px-4 text-center space-y-4">
        <div className="w-14 h-14 mx-auto rounded-2xl bg-[#2E7BFF]/15 text-[#2E7BFF] dark:text-[#68A2FF] flex items-center justify-center">
          <Video className="w-7 h-7" />
        </div>
        <h2 className="text-2xl font-bold tracking-tight">ApexNova Tube Studio</h2>
        <p className="text-sm text-slate-600 dark:text-[#9BB0D4]">
          Sign in to upload videos up to 150 MB, manage your channel, view analytics, and publish apps or pages to your own custom URL.
        </p>
        <div className="flex items-center justify-center gap-3 pt-2">
          <button
            type="button"
            onClick={onRequireSignIn}
            className="min-h-[42px] px-5 rounded-xl bg-[#2E7BFF] hover:bg-[#1D64E8] text-white text-sm font-bold whitespace-nowrap shrink-0"
          >
            Sign In to Open Studio
          </button>
          <button
            type="button"
            onClick={onBackToTube}
            className="min-h-[42px] px-4 rounded-xl border border-slate-200 dark:border-[#1E2B4A] text-sm font-semibold whitespace-nowrap shrink-0"
          >
            Back to Tube
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col lg:flex-row gap-5 min-h-[calc(100vh-88px)]">
      {/* Studio Left Sub-Nav */}
      <aside className="lg:w-60 shrink-0 rounded-2xl border border-[#E2E8F0] dark:border-[#1E2B4A] bg-[#F1F5FB] dark:bg-[#0D152B] p-3 flex flex-col gap-1">
        <div className="px-2.5 py-2 mb-1 flex items-center justify-between gap-2">
          <div>
            <div className="text-xs font-bold uppercase tracking-wider text-[#2E7BFF] dark:text-[#68A2FF]">
              Tube Studio
            </div>
            <div className="text-xs text-[#64748B] dark:text-[#9BB0D4] truncate max-w-[140px]">
              {myChannels[0]?.name || displayName || 'Creator'}
            </div>
          </div>
          <button
            type="button"
            onClick={() => selectTab('upload')}
            className="w-8 h-8 rounded-lg bg-[#2E7BFF] hover:bg-[#1D64E8] text-white inline-flex items-center justify-center shrink-0"
            title="Upload Video"
            aria-label="Upload Video"
          >
            <Plus className="w-4 h-4" />
          </button>
        </div>

        <div className="flex lg:flex-col gap-1 overflow-x-auto pb-1 lg:pb-0">
          {STUDIO_NAV.map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => selectTab(item.id)}
                className={`min-h-[40px] px-3 rounded-xl text-xs font-semibold flex items-center gap-2.5 whitespace-nowrap shrink-0 transition-colors ${
                  active
                    ? 'bg-[#2E7BFF]/15 text-[#1D64E8] dark:text-[#7EB0FF]'
                    : 'text-[#64748B] dark:text-[#9BB0D4] hover:bg-black/5 dark:hover:bg-white/5'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>

        <div className="hidden lg:flex flex-col gap-1 mt-auto pt-3 border-t border-[#E2E8F0] dark:border-[#1E2B4A]">
          <button
            type="button"
            onClick={onBackToTube}
            className="min-h-[38px] px-3 rounded-xl text-xs font-semibold flex items-center gap-2 text-[#64748B] dark:text-[#9BB0D4] hover:bg-black/5 dark:hover:bg-white/5 whitespace-nowrap shrink-0"
          >
            <ArrowLeft className="w-4 h-4 shrink-0" />
            <span>Back to Tube</span>
          </button>
          <button
            type="button"
            onClick={onBackToAI}
            className="min-h-[38px] px-3 rounded-xl text-xs font-semibold flex items-center gap-2 text-[#2E7BFF] dark:text-[#68A2FF] hover:bg-[#2E7BFF]/10 whitespace-nowrap shrink-0"
          >
            <ExternalLink className="w-4 h-4 shrink-0" />
            <span>Back to AI</span>
          </button>
        </div>
      </aside>

      {/* Studio Main Content */}
      <div className="flex-1 min-w-0 space-y-5 pb-12">
        {/* DASHBOARD TAB */}
        {tab === 'dashboard' && (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h1 className="text-xl sm:text-2xl font-bold tracking-tight">Channel Dashboard</h1>
                <p className="text-xs text-[#64748B] dark:text-[#9BB0D4] mt-0.5">
                  Real performance across your ApexNova Tube uploads and channels.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => selectTab('links')}
                  className="min-h-[40px] px-3.5 rounded-xl border border-[#E2E8F0] dark:border-[#1E2B4A] text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
                >
                  <Globe className="w-4 h-4 text-[#2E7BFF]" />
                  <span>Manage URLs</span>
                </button>
                <button
                  type="button"
                  onClick={() => selectTab('upload')}
                  className="min-h-[40px] px-4 rounded-xl bg-[#2E7BFF] hover:bg-[#1D64E8] text-white text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
                >
                  <Upload className="w-4 h-4" />
                  <span>Upload Video</span>
                </button>
              </div>
            </div>

            {/* KPI Cards */}
            <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-6 gap-3">
              {[
                { label: 'Total Views', value: formatCompactCount(stats.views), icon: Eye },
                { label: 'Subscribers', value: formatCompactCount(stats.subscribers), icon: Users },
                { label: 'Published', value: String(stats.live), icon: Film },
                { label: 'Drafts', value: String(stats.drafts), icon: Edit3 },
                { label: 'Likes', value: formatCompactCount(stats.likes), icon: Heart },
                { label: 'Comments', value: formatCompactCount(stats.comments), icon: MessageCircle },
              ].map((kpi) => {
                const Icon = kpi.icon;
                return (
                  <div
                    key={kpi.label}
                    className="rounded-2xl border border-[#E2E8F0] dark:border-[#1E2B4A] bg-[#F1F5FB] dark:bg-[#0D152B] p-4"
                  >
                    <div className="flex items-center justify-between text-[#64748B] dark:text-[#9BB0D4] text-[11px] font-semibold">
                      <span>{kpi.label}</span>
                      <Icon className="w-3.5 h-3.5 text-[#2E7BFF] dark:text-[#68A2FF]" />
                    </div>
                    <div className="text-2xl font-bold tabular-nums mt-1.5">{kpi.value}</div>
                  </div>
                );
              })}
            </div>

            <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
              {/* Top Video */}
              <div className="xl:col-span-2 rounded-2xl border border-[#E2E8F0] dark:border-[#1E2B4A] bg-[#F1F5FB] dark:bg-[#0D152B] p-4 sm:p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-bold flex items-center gap-2">
                    <BarChart3 className="w-4 h-4 text-[#2E7BFF] dark:text-[#68A2FF]" />
                    <span>Top Performing Upload</span>
                  </h2>
                  <button
                    type="button"
                    onClick={() => selectTab('content')}
                    className="text-xs font-semibold text-[#2E7BFF] dark:text-[#68A2FF] hover:underline"
                  >
                    View all
                  </button>
                </div>
                {stats.topVideo ? (
                  <div className="flex flex-col sm:flex-row gap-4 items-start">
                    <button
                      type="button"
                      onClick={() => onWatchVideo(stats.topVideo!.id)}
                      className="w-full sm:w-56 aspect-video rounded-xl overflow-hidden bg-slate-900 relative shrink-0 group"
                    >
                      {stats.topVideo.thumbnailUrl ? (
                        <img
                          src={apiUrl(stats.topVideo.thumbnailUrl)}
                          alt={stats.topVideo.title}
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                        />
                      ) : (
                        <div
                          className={`w-full h-full bg-gradient-to-br ${getCardFallbackGradient(stats.topVideo.id)} flex items-center justify-center`}
                        >
                          <Play className="w-8 h-8 text-white/80" />
                        </div>
                      )}
                    </button>
                    <div className="min-w-0 flex-1 space-y-1.5">
                      <div className="font-bold text-base line-clamp-2">{stats.topVideo.title}</div>
                      <div className="text-xs text-[#64748B] dark:text-[#9BB0D4] tabular-nums">
                        {formatCompactCount(stats.topVideo.viewsCount)} views · {formatCompactCount(stats.topVideo.likesCount)} likes · {stats.topVideo.commentsJson?.length || 0} comments
                      </div>
                      <p className="text-xs text-[#64748B] dark:text-[#9BB0D4] line-clamp-2">
                        {stats.topVideo.description || 'No description added yet.'}
                      </p>
                      <div className="flex items-center gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => onWatchVideo(stats.topVideo!.id)}
                          className="min-h-[34px] px-3 rounded-lg bg-[#2E7BFF] text-white text-xs font-semibold"
                        >
                          Watch
                        </button>
                        <button
                          type="button"
                          onClick={() => openEditModal(stats.topVideo!)}
                          className="min-h-[34px] px-3 rounded-lg border border-[#E2E8F0] dark:border-[#1E2B4A] text-xs font-semibold"
                        >
                          Edit
                        </button>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="py-8 text-center space-y-2">
                    <p className="text-xs text-[#64748B] dark:text-[#9BB0D4]">
                      You have not uploaded any videos yet.
                    </p>
                    <button
                      type="button"
                      onClick={() => selectTab('upload')}
                      className="min-h-[38px] px-4 rounded-xl bg-[#2E7BFF] text-white text-xs font-bold"
                    >
                      Upload Your First Video
                    </button>
                  </div>
                )}
              </div>

              {/* Safety Standing */}
              <div className="rounded-2xl border border-[#E2E8F0] dark:border-[#1E2B4A] bg-[#F1F5FB] dark:bg-[#0D152B] p-4 sm:p-5 space-y-3">
                <h2 className="text-sm font-bold flex items-center gap-2">
                  {moderation?.isBanned ? (
                    <ShieldAlert className="w-4 h-4 text-rose-500" />
                  ) : (
                    <ShieldCheck className="w-4 h-4 text-emerald-500" />
                  )}
                  <span>Safety Standing</span>
                </h2>
                <div className="text-xs text-[#64748B] dark:text-[#9BB0D4] space-y-2">
                  <div className="flex items-center justify-between">
                    <span>Policy Strikes</span>
                    <span className="font-bold tabular-nums text-[#0F172A] dark:text-[#F1F5F3]">
                      {moderation ? `${moderation.strikesCount} / ${moderation.maxStrikes}` : '0 / 8'}
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-black/10 dark:bg-white/10 overflow-hidden">
                    <div
                      className={`h-full rounded-full ${
                        moderation && moderation.strikesCount >= 5 ? 'bg-rose-500' : 'bg-[#2E7BFF]'
                      }`}
                      style={{
                        width: `${Math.min(100, ((moderation?.strikesCount || 0) / (moderation?.maxStrikes || 8)) * 100)}%`,
                      }}
                    />
                  </div>
                  <p>
                    {moderation?.isBanned
                      ? moderation.banReason || 'Uploading is currently restricted.'
                      : 'Keep uploads family-friendly and original to stay in good standing.'}
                  </p>
                </div>
              </div>
            </div>

            {/* Recent Comments */}
            <div className="rounded-2xl border border-[#E2E8F0] dark:border-[#1E2B4A] bg-[#F1F5FB] dark:bg-[#0D152B] p-4 sm:p-5 space-y-3">
              <h2 className="text-sm font-bold">Recent Comments</h2>
              {stats.recentComments.length === 0 ? (
                <p className="text-xs text-[#64748B] dark:text-[#9BB0D4]">
                  Comments on your videos will appear here.
                </p>
              ) : (
                <div className="divide-y divide-[#E2E8F0] dark:divide-[#1E2B4A]">
                  {stats.recentComments.map((cm) => (
                    <div key={cm.id} className="py-2.5 flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="text-xs font-semibold">
                          {cm.authorName} · <span className="font-normal text-[#64748B] dark:text-[#9BB0D4]">{formatRelativeTime(cm.createdAt)}</span>
                        </div>
                        <p className="text-xs text-[#0F172A] dark:text-[#C5D2E8] mt-0.5 line-clamp-2">
                          {cm.text}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => onWatchVideo(cm.videoId)}
                        className="text-[11px] font-semibold text-[#2E7BFF] dark:text-[#68A2FF] hover:underline whitespace-nowrap shrink-0"
                      >
                        {cm.videoTitle.slice(0, 22)}
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* UPLOAD VIDEO TAB */}
        {tab === 'upload' && (
          <div className="space-y-5 max-w-4xl">
            <div>
              <h1 className="text-xl sm:text-2xl font-bold tracking-tight">Upload to ApexNova Tube</h1>
              <p className="text-xs text-[#64748B] dark:text-[#9BB0D4] mt-0.5">
                Upload videos, audio, images, or games up to 150 MB with real chunked progress.
              </p>
            </div>

            {uploadError && (
              <div className="rounded-xl border border-rose-500/35 bg-rose-500/10 px-4 py-2.5 text-xs text-rose-700 dark:text-rose-300">
                {uploadError}
              </div>
            )}

            {/* Drag and drop zone */}
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDragOver(true);
              }}
              onDragLeave={() => setDragOver(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragOver(false);
                const f = e.dataTransfer.files?.[0];
                if (f) handleSelectUploadFile(f);
              }}
              className={`rounded-2xl border-2 border-dashed p-6 sm:p-8 text-center transition-colors ${
                dragOver
                  ? 'border-[#2E7BFF] bg-[#2E7BFF]/10'
                  : 'border-[#E2E8F0] dark:border-[#1E2B4A] bg-[#F1F5FB] dark:bg-[#0D152B]'
              }`}
            >
              <div className="w-12 h-12 mx-auto rounded-2xl bg-[#2E7BFF]/15 text-[#2E7BFF] dark:text-[#68A2FF] flex items-center justify-center mb-3">
                {isUploadingMedia ? (
                  <Loader2 className="w-6 h-6 animate-spin" />
                ) : uploadedMedia ? (
                  <CheckCircle2 className="w-6 h-6 text-emerald-500" />
                ) : (
                  <Upload className="w-6 h-6" />
                )}
              </div>

              {isUploadingMedia ? (
                <div className="max-w-sm mx-auto space-y-2">
                  <div className="text-sm font-semibold">
                    Uploading {uploadFile?.name || 'file'} · <span className="tabular-nums">{uploadProgress}%</span>
                  </div>
                  <div className="h-2 rounded-full bg-black/10 dark:bg-white/10 overflow-hidden">
                    <div
                      className="h-full bg-[#2E7BFF] transition-all"
                      style={{ width: `${uploadProgress}%` }}
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => uploadAbortRef.current?.abort()}
                    className="text-xs font-semibold text-rose-600 dark:text-rose-400 hover:underline"
                  >
                    Cancel Upload
                  </button>
                </div>
              ) : uploadedMedia ? (
                <div className="space-y-1.5">
                  <div className="text-sm font-bold text-emerald-600 dark:text-emerald-400">
                    Ready to publish: {uploadedMedia.fileName}
                  </div>
                  <div className="text-xs text-[#64748B] dark:text-[#9BB0D4] tabular-nums">
                    {formatFileSize(uploadedMedia.sizeBytes)} · {uploadedMedia.mimeType}
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setUploadedMedia(null);
                      setUploadFile(null);
                      setUploadProgress(0);
                    }}
                    className="text-xs font-semibold text-[#2E7BFF] dark:text-[#68A2FF] hover:underline"
                  >
                    Choose a different file
                  </button>
                </div>
              ) : (
                <div className="space-y-2">
                  <div className="text-sm font-bold">Drag and drop video or media here</div>
                  <p className="text-xs text-[#64748B] dark:text-[#9BB0D4]">
                    MP4, WebM, MOV, MP3, PNG, JPG, GIF up to 150 MB
                  </p>
                  <label className="inline-flex min-h-[40px] px-4 items-center gap-2 rounded-xl bg-[#2E7BFF] hover:bg-[#1D64E8] text-white text-xs font-bold cursor-pointer mt-1">
                    <Upload className="w-4 h-4" />
                    <span>Select File</span>
                    <input
                      type="file"
                      accept="video/*,audio/*,image/*"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) handleSelectUploadFile(f);
                      }}
                    />
                  </label>
                </div>
              )}
            </div>

            {/* Metadata Grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 rounded-2xl border border-[#E2E8F0] dark:border-[#1E2B4A] bg-[#F1F5FB] dark:bg-[#0D152B] p-4 sm:p-5">
              <div className="md:col-span-2">
                <label className="block text-xs font-semibold mb-1">Title</label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Give your video a catchy title (include #Shorts for vertical feed)"
                  maxLength={140}
                  className="w-full h-10 rounded-xl border border-[#E2E8F0] dark:border-[#1E2B4A] bg-white dark:bg-[#050914] px-3 text-sm focus:outline-none focus:border-[#2E7BFF]"
                />
              </div>

              <div className="md:col-span-2">
                <label className="block text-xs font-semibold mb-1">Description</label>
                <textarea
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  rows={3}
                  placeholder="Tell viewers about your video..."
                  className="w-full rounded-xl border border-[#E2E8F0] dark:border-[#1E2B4A] bg-white dark:bg-[#050914] px-3 py-2 text-xs focus:outline-none focus:border-[#2E7BFF]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">Channel</label>
                <div className="flex gap-2">
                  <select
                    value={selectedChannelId}
                    onChange={(e) => setSelectedChannelId(e.target.value)}
                    className="flex-1 h-10 rounded-xl border border-[#E2E8F0] dark:border-[#1E2B4A] bg-white dark:bg-[#050914] px-3 text-xs focus:outline-none focus:border-[#2E7BFF]"
                  >
                    {myChannels.length === 0 && <option value="">No channel yet</option>}
                    {myChannels.map((ch) => (
                      <option key={ch.id} value={ch.id}>
                        {ch.name} (@{ch.handle})
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() => setShowInlineChannel((v) => !v)}
                    className="h-10 px-3 rounded-xl border border-[#E2E8F0] dark:border-[#1E2B4A] text-xs font-semibold whitespace-nowrap shrink-0"
                  >
                    + New
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">Category</label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="w-full h-10 rounded-xl border border-[#E2E8F0] dark:border-[#1E2B4A] bg-white dark:bg-[#050914] px-3 text-xs focus:outline-none focus:border-[#2E7BFF]"
                >
                  {UPLOAD_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">Content Type</label>
                <select
                  value={kind}
                  onChange={(e) => setKind(e.target.value as StudioCreationKind)}
                  className="w-full h-10 rounded-xl border border-[#E2E8F0] dark:border-[#1E2B4A] bg-white dark:bg-[#050914] px-3 text-xs focus:outline-none focus:border-[#2E7BFF]"
                >
                  <option value="video">Video</option>
                  <option value="game">Game / Interactive</option>
                  <option value="audio">Audio / Music</option>
                  <option value="image">Image / Art</option>
                  <option value="prompt">AI Prompt</option>
                  <option value="document">Document</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">Tags (comma separated)</label>
                <input
                  type="text"
                  value={tagsInput}
                  onChange={(e) => setTagsInput(e.target.value)}
                  placeholder="gaming, shorts, tutorial"
                  className="w-full h-10 rounded-xl border border-[#E2E8F0] dark:border-[#1E2B4A] bg-white dark:bg-[#050914] px-3 text-xs focus:outline-none focus:border-[#2E7BFF]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">Thumbnail Image (optional)</label>
                <div className="flex items-center gap-2">
                  <label className="min-h-[40px] px-3 rounded-xl border border-[#E2E8F0] dark:border-[#1E2B4A] bg-white dark:bg-[#050914] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer">
                    {thumbUploading ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <ImageIcon className="w-3.5 h-3.5 text-[#2E7BFF]" />
                    )}
                    <span>{thumbnailUrl ? 'Change Thumbnail' : 'Upload Thumbnail'}</span>
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) handleSelectThumb(f, 'upload');
                      }}
                    />
                  </label>
                  {thumbnailUrl && (
                    <img
                      src={apiUrl(thumbnailUrl)}
                      alt={thumbFile?.name || 'Thumbnail preview'}
                      className="w-16 h-9 rounded-lg object-cover border border-[#E2E8F0] dark:border-[#1E2B4A]"
                    />
                  )}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">
                  Custom Live URL Slug (optional)
                </label>
                <div className="flex items-center rounded-xl border border-[#E2E8F0] dark:border-[#1E2B4A] bg-white dark:bg-[#050914] overflow-hidden focus-within:border-[#2E7BFF]">
                  <span className="px-2.5 text-[11px] font-mono text-[#64748B] dark:text-[#9BB0D4] border-r border-[#E2E8F0] dark:border-[#1E2B4A]">
                    /
                  </span>
                  <input
                    type="text"
                    value={customSlug}
                    onChange={(e) => setCustomSlug(sanitizeSlugInput(e.target.value))}
                    placeholder="my-video-link"
                    className="flex-1 h-10 px-2.5 bg-transparent text-xs font-mono focus:outline-none"
                  />
                </div>
              </div>

              <div className="md:col-span-2">
                <label className="block text-xs font-semibold mb-1">AI Prompt (optional, for Remix in AI)</label>
                <input
                  type="text"
                  value={promptText}
                  onChange={(e) => setPromptText(e.target.value)}
                  placeholder="Share the prompt so viewers can remix it in ApexNova AI"
                  className="w-full h-10 rounded-xl border border-[#E2E8F0] dark:border-[#1E2B4A] bg-white dark:bg-[#050914] px-3 text-xs focus:outline-none focus:border-[#2E7BFF]"
                />
              </div>

              <div className="md:col-span-2 flex items-center gap-2 text-xs text-[#64748B] dark:text-[#9BB0D4]">
                <input
                  id="tube-outside-apex"
                  type="checkbox"
                  checked={madeOutsideApex}
                  onChange={(e) => setMadeOutsideApex(e.target.checked)}
                  className="rounded border-slate-400"
                />
                <label htmlFor="tube-outside-apex">Created outside ApexNova AI</label>
              </div>

              {showInlineChannel && (
                <div className="md:col-span-2 rounded-xl border border-[#2E7BFF]/30 bg-[#2E7BFF]/5 p-4 space-y-3">
                  <div className="text-xs font-bold text-[#1D64E8] dark:text-[#7EB0FF]">
                    Quick Create Channel
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <input
                      type="text"
                      value={newChName}
                      onChange={(e) => setNewChName(e.target.value)}
                      placeholder="Channel name"
                      className="h-9 rounded-lg border border-[#E2E8F0] dark:border-[#1E2B4A] bg-white dark:bg-[#050914] px-3 text-xs"
                    />
                    <input
                      type="text"
                      value={newChHandle}
                      onChange={(e) => setNewChHandle(e.target.value)}
                      placeholder="Handle (e.g. cyber-studio)"
                      className="h-9 rounded-lg border border-[#E2E8F0] dark:border-[#1E2B4A] bg-white dark:bg-[#050914] px-3 text-xs"
                    />
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={savingChannel}
                      onClick={(e) => handleCreateChannel(e)}
                      className="min-h-[34px] px-3 rounded-lg bg-[#2E7BFF] text-white text-xs font-bold"
                    >
                      {savingChannel ? 'Creating...' : 'Create Channel'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowInlineChannel(false)}
                      className="min-h-[34px] px-3 rounded-lg border border-[#E2E8F0] dark:border-[#1E2B4A] text-xs font-semibold"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              )}

              <div className="md:col-span-2 flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-[#E2E8F0] dark:border-[#1E2B4A]">
                <button
                  type="button"
                  disabled={publishing || isUploadingMedia}
                  onClick={() => handlePublishUpload(true)}
                  className="min-h-[42px] px-4 rounded-xl border border-[#E2E8F0] dark:border-[#1E2B4A] text-xs font-semibold disabled:opacity-50"
                >
                  Save as Draft
                </button>
                <button
                  type="button"
                  disabled={publishing || isUploadingMedia}
                  onClick={() => handlePublishUpload(false)}
                  className="min-h-[42px] px-5 rounded-xl bg-[#2E7BFF] hover:bg-[#1D64E8] text-white text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-50"
                >
                  {publishing ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Publishing...</span>
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className="w-4 h-4" />
                      <span>Publish Live Now</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* CONTENT MANAGER TAB */}
        {tab === 'content' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h1 className="text-xl sm:text-2xl font-bold tracking-tight">Channel Content</h1>
                <p className="text-xs text-[#64748B] dark:text-[#9BB0D4] mt-0.5 tabular-nums">
                  {myCreations.length} total uploads · {stats.live} live · {stats.drafts} drafts
                </p>
              </div>
              <div className="flex items-center gap-2">
                {(['all', 'live', 'draft'] as const).map((f) => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => setContentFilter(f)}
                    className={`min-h-[34px] px-3 rounded-lg text-xs font-semibold capitalize ${
                      contentFilter === f
                        ? 'bg-[#2E7BFF] text-white'
                        : 'border border-[#E2E8F0] dark:border-[#1E2B4A] text-[#64748B] dark:text-[#9BB0D4]'
                    }`}
                  >
                    {f}
                  </button>
                ))}
              </div>
            </div>

            {filteredCreations.length === 0 ? (
              <div className="rounded-2xl border border-[#E2E8F0] dark:border-[#1E2B4A] bg-[#F1F5FB] dark:bg-[#0D152B] p-10 text-center space-y-3">
                <Film className="w-8 h-8 mx-auto text-[#2E7BFF]" />
                <div className="text-sm font-bold">No uploads match this filter</div>
                <button
                  type="button"
                  onClick={() => selectTab('upload')}
                  className="min-h-[40px] px-4 rounded-xl bg-[#2E7BFF] text-white text-xs font-bold"
                >
                  Upload Video
                </button>
              </div>
            ) : (
              <div className="rounded-2xl border border-[#E2E8F0] dark:border-[#1E2B4A] bg-[#F1F5FB] dark:bg-[#0D152B] overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-[#E2E8F0] dark:border-[#1E2B4A] text-[#64748B] dark:text-[#9BB0D4]">
                      <th className="py-3 px-4 font-semibold">Video</th>
                      <th className="py-3 px-3 font-semibold">Visibility</th>
                      <th className="py-3 px-3 font-semibold">Date</th>
                      <th className="py-3 px-3 font-semibold text-right">Views</th>
                      <th className="py-3 px-3 font-semibold text-right">Likes</th>
                      <th className="py-3 px-3 font-semibold text-right">Comments</th>
                      <th className="py-3 px-4 font-semibold text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2E8F0] dark:divide-[#1E2B4A]">
                    {filteredCreations.map((item) => {
                      const isDraft = item.moderationStatus === 'draft';
                      return (
                        <tr key={item.id} className="hover:bg-black/[0.02] dark:hover:bg-white/[0.02]">
                          <td className="py-3 px-4">
                            <div className="flex items-center gap-3 min-w-[220px]">
                              <button
                                type="button"
                                onClick={() => onWatchVideo(item.id)}
                                className="w-24 aspect-video rounded-lg overflow-hidden bg-slate-900 shrink-0"
                              >
                                {item.thumbnailUrl ? (
                                  <img
                                    src={apiUrl(item.thumbnailUrl)}
                                    alt={item.title}
                                    className="w-full h-full object-cover"
                                  />
                                ) : (
                                  <div
                                    className={`w-full h-full bg-gradient-to-br ${getCardFallbackGradient(item.id)} flex items-center justify-center`}
                                  >
                                    <Play className="w-4 h-4 text-white/80" />
                                  </div>
                                )}
                              </button>
                              <div className="min-w-0">
                                <button
                                  type="button"
                                  onClick={() => onWatchVideo(item.id)}
                                  className="font-semibold text-left line-clamp-1 hover:text-[#2E7BFF]"
                                >
                                  {item.title}
                                </button>
                                <div className="text-[11px] text-[#64748B] dark:text-[#9BB0D4]">
                                  {kindLabel(item.kind)} · {item.category}
                                </div>
                              </div>
                            </div>
                          </td>
                          <td className="py-3 px-3 whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => handleToggleDraftLive(item)}
                              className={`text-[11px] font-bold px-2 py-0.5 rounded-md ${
                                isDraft
                                  ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                                  : 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                              }`}
                            >
                              {isDraft ? 'Draft' : 'Live'}
                            </button>
                          </td>
                          <td className="py-3 px-3 whitespace-nowrap text-[#64748B] dark:text-[#9BB0D4]">
                            {formatRelativeTime(item.createdAt)}
                          </td>
                          <td className="py-3 px-3 text-right tabular-nums">
                            {formatCompactCount(item.viewsCount)}
                          </td>
                          <td className="py-3 px-3 text-right tabular-nums">
                            {formatCompactCount(item.likesCount)}
                          </td>
                          <td className="py-3 px-3 text-right tabular-nums">
                            {item.commentsJson?.length || 0}
                          </td>
                          <td className="py-3 px-4 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => openEditModal(item)}
                                className="p-2 rounded-lg hover:bg-black/5 dark:hover:bg-white/10"
                                title="Edit video"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  onOpenPublishUrlModal({
                                    title: item.title,
                                    description: item.description,
                                    kind: item.kind === 'other' ? 'document' : item.kind,
                                    mediaUrl: item.mediaUrl,
                                    htmlContent: item.htmlGameCode,
                                    thumbnailUrl: item.thumbnailUrl,
                                    linkedCreationId: item.id,
                                  })
                                }
                                className="p-2 rounded-lg hover:bg-black/5 dark:hover:bg-white/10 text-[#2E7BFF] dark:text-[#68A2FF]"
                                title="Publish to custom URL"
                              >
                                <Globe className="w-3.5 h-3.5" />
                              </button>
                              {deleteConfirmId === item.id ? (
                                <button
                                  type="button"
                                  onClick={() => handleDeleteCreation(item.id)}
                                  className="px-2 py-1 rounded-lg bg-rose-600 text-white text-[11px] font-bold"
                                >
                                  Confirm
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => setDeleteConfirmId(item.id)}
                                  className="p-2 rounded-lg hover:bg-rose-500/10 text-rose-500"
                                  title="Delete"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* PUBLISHED LINKS TAB */}
        {tab === 'links' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h1 className="text-xl sm:text-2xl font-bold tracking-tight">Published Custom URLs</h1>
                <p className="text-xs text-[#64748B] dark:text-[#9BB0D4] mt-0.5">
                  Publish any website, game, video, audio, or document to a clean link like{' '}
                  <span className="font-mono">{origin.replace(/^https?:\/\//, '')}/your-slug</span>.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowNewLinkComposer((v) => !v)}
                className="min-h-[40px] px-4 rounded-xl bg-[#2E7BFF] hover:bg-[#1D64E8] text-white text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
              >
                <Plus className="w-4 h-4" />
                <span>Publish New Page / App</span>
              </button>
            </div>

            {showNewLinkComposer && (
              <form
                onSubmit={handleCreateStandaloneLink}
                className="rounded-2xl border border-[#2E7BFF]/40 bg-[#F1F5FB] dark:bg-[#0D152B] p-4 sm:p-5 space-y-3"
              >
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-bold">Publish Anything to Your Own URL</h2>
                  <button
                    type="button"
                    onClick={() => setShowNewLinkComposer(false)}
                    className="p-1.5 rounded-lg hover:bg-black/5 dark:hover:bg-white/10"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold mb-1">URL Slug</label>
                    <input
                      type="text"
                      value={newLinkSlug}
                      onChange={(e) => setNewLinkSlug(sanitizeSlugInput(e.target.value))}
                      placeholder="my-awesome-app"
                      className="w-full h-9 rounded-lg border border-[#E2E8F0] dark:border-[#1E2B4A] bg-white dark:bg-[#050914] px-2.5 text-xs font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold mb-1">Title</label>
                    <input
                      type="text"
                      value={newLinkTitle}
                      onChange={(e) => setNewLinkTitle(e.target.value)}
                      placeholder="My App"
                      className="w-full h-9 rounded-lg border border-[#E2E8F0] dark:border-[#1E2B4A] bg-white dark:bg-[#050914] px-2.5 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold mb-1">Type</label>
                    <select
                      value={newLinkKind}
                      onChange={(e) => setNewLinkKind(e.target.value as PublishedPageKind)}
                      className="w-full h-9 rounded-lg border border-[#E2E8F0] dark:border-[#1E2B4A] bg-white dark:bg-[#050914] px-2.5 text-xs"
                    >
                      <option value="website">Website / HTML App</option>
                      <option value="game">HTML Game</option>
                      <option value="video">Video URL</option>
                      <option value="image">Image URL</option>
                      <option value="audio">Audio URL</option>
                      <option value="document">Document</option>
                      <option value="code">Code Snippet</option>
                      <option value="prompt">AI Prompt</option>
                    </select>
                  </div>
                </div>
                <input
                  type="text"
                  value={newLinkDesc}
                  onChange={(e) => setNewLinkDesc(e.target.value)}
                  placeholder="Short description (optional)"
                  className="w-full h-9 rounded-lg border border-[#E2E8F0] dark:border-[#1E2B4A] bg-white dark:bg-[#050914] px-2.5 text-xs"
                />
                {newLinkKind === 'website' || newLinkKind === 'game' ? (
                  <textarea
                    value={newLinkHtml}
                    onChange={(e) => setNewLinkHtml(e.target.value)}
                    rows={6}
                    className="w-full rounded-lg border border-[#E2E8F0] dark:border-[#1E2B4A] bg-white dark:bg-[#050914] p-2.5 text-xs font-mono"
                  />
                ) : (
                  <input
                    type="text"
                    value={newLinkMediaUrl}
                    onChange={(e) => setNewLinkMediaUrl(e.target.value)}
                    placeholder="Direct media URL (https://... or /api/uploads/media/...)"
                    className="w-full h-9 rounded-lg border border-[#E2E8F0] dark:border-[#1E2B4A] bg-white dark:bg-[#050914] px-2.5 text-xs"
                  />
                )}
                <div className="flex items-center justify-end gap-2">
                  <button
                    type="submit"
                    disabled={savingNewLink}
                    className="min-h-[38px] px-4 rounded-xl bg-[#2E7BFF] hover:bg-[#1D64E8] text-white text-xs font-bold"
                  >
                    {savingNewLink ? 'Publishing...' : 'Publish Live URL'}
                  </button>
                </div>
              </form>
            )}

            {loadingLinks ? (
              <div className="py-10 flex items-center justify-center gap-2 text-xs text-[#64748B] dark:text-[#9BB0D4]">
                <Loader2 className="w-4 h-4 animate-spin text-[#2E7BFF]" />
                <span>Loading your published links...</span>
              </div>
            ) : publishedLinks.length === 0 ? (
              <div className="rounded-2xl border border-[#E2E8F0] dark:border-[#1E2B4A] bg-[#F1F5FB] dark:bg-[#0D152B] p-10 text-center space-y-2">
                <Globe className="w-8 h-8 mx-auto text-[#2E7BFF]" />
                <div className="text-sm font-bold">No published custom URLs yet</div>
                <p className="text-xs text-[#64748B] dark:text-[#9BB0D4]">
                  Publish a video, website, or game from Tube Studio or ApexNova IDE to claim your own link.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {publishedLinks.map((pg) => (
                  <div
                    key={pg.slug}
                    className="rounded-2xl border border-[#E2E8F0] dark:border-[#1E2B4A] bg-[#F1F5FB] dark:bg-[#0D152B] p-4 space-y-2"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-sm font-bold truncate">{pg.title}</div>
                        <div className="text-xs font-mono text-[#2E7BFF] dark:text-[#68A2FF] truncate">
                          /{pg.slug}
                        </div>
                      </div>
                      <span className="text-[11px] font-semibold capitalize px-2 py-0.5 rounded-md bg-black/5 dark:bg-white/10">
                        {pg.kind}
                      </span>
                    </div>
                    <div className="text-[11px] text-[#64748B] dark:text-[#9BB0D4] tabular-nums">
                      {formatCompactCount(pg.viewsCount)} views · Updated {formatRelativeTime(pg.updatedAt)}
                    </div>
                    <div className="flex items-center gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => {
                          navigator.clipboard?.writeText(`${origin}/${pg.slug}`).catch(() => undefined);
                          setCopiedSlug(pg.slug);
                          onNotify(`Copied ${origin}/${pg.slug}`);
                          window.setTimeout(() => setCopiedSlug(null), 1600);
                        }}
                        className="min-h-[34px] px-3 rounded-lg border border-[#E2E8F0] dark:border-[#1E2B4A] text-xs font-semibold inline-flex items-center gap-1"
                      >
                        {copiedSlug === pg.slug ? (
                          <Check className="w-3.5 h-3.5 text-emerald-500" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                        <span>{copiedSlug === pg.slug ? 'Copied' : 'Copy'}</span>
                      </button>
                      <a
                        href={`/${pg.slug}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="min-h-[34px] px-3 rounded-lg bg-[#2E7BFF] text-white text-xs font-semibold inline-flex items-center gap-1"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        <span>Open</span>
                      </a>
                      {deleteLinkSlug === pg.slug ? (
                        <button
                          type="button"
                          onClick={() => handleDeleteLink(pg.slug)}
                          className="min-h-[34px] px-3 rounded-lg bg-rose-600 text-white text-xs font-bold ml-auto"
                        >
                          Confirm
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setDeleteLinkSlug(pg.slug)}
                          className="p-2 rounded-lg text-rose-500 hover:bg-rose-500/10 ml-auto"
                          title="Delete URL"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* CUSTOMIZATION TAB */}
        {tab === 'customize' && (
          <div className="space-y-5 max-w-4xl">
            <div>
              <h1 className="text-xl sm:text-2xl font-bold tracking-tight">Channel Customization</h1>
              <p className="text-xs text-[#64748B] dark:text-[#9BB0D4] mt-0.5">
                Create or personalize your ApexNova Tube channels with custom avatars and banners.
              </p>
            </div>

            {myChannels.length > 0 && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {myChannels.map((ch) => {
                  const avatar = getChannelAvatar(ch);
                  return (
                    <div
                      key={ch.id}
                      className="rounded-2xl border border-[#E2E8F0] dark:border-[#1E2B4A] bg-[#F1F5FB] dark:bg-[#0D152B] overflow-hidden"
                    >
                      <div
                        className={`h-20 w-full bg-gradient-to-r ${ch.bannerGradient || TUBE_BANNER_PRESETS[0].id} relative`}
                      >
                        {ch.bannerUrl && (
                          <img
                            src={apiUrl(ch.bannerUrl)}
                            alt={ch.name}
                            className="w-full h-full object-cover"
                          />
                        )}
                      </div>
                      <div className="p-4 space-y-2.5">
                        <div className="flex items-center gap-3 -mt-9">
                          <div className="w-14 h-14 rounded-2xl border-2 border-[#F1F5FB] dark:border-[#0D152B] bg-[#2E7BFF] text-white flex items-center justify-center text-2xl overflow-hidden shrink-0">
                            {avatar ? (
                              <img
                                src={apiUrl(avatar)}
                                alt={ch.name}
                                className="w-full h-full object-cover"
                              />
                            ) : (
                              <span>{ch.avatarEmoji || '⚡'}</span>
                            )}
                          </div>
                          <div className="min-w-0 pt-5">
                            <div className="font-bold text-sm truncate">{ch.name}</div>
                            <div className="text-xs text-[#64748B] dark:text-[#9BB0D4] tabular-nums">
                              @{ch.handle} · {formatCompactCount(ch.followersCount)} subscribers
                            </div>
                          </div>
                        </div>
                        <p className="text-xs text-[#64748B] dark:text-[#9BB0D4] line-clamp-2">
                          {ch.bio || 'No channel description yet.'}
                        </p>
                        <div className="flex items-center gap-2 pt-1">
                          <button
                            type="button"
                            onClick={() => startEditChannel(ch)}
                            className="min-h-[34px] px-3 rounded-lg bg-[#2E7BFF] text-white text-xs font-semibold"
                          >
                            Customize
                          </button>
                          <button
                            type="button"
                            onClick={() => onOpenChannel(ch.handle)}
                            className="min-h-[34px] px-3 rounded-lg border border-[#E2E8F0] dark:border-[#1E2B4A] text-xs font-semibold"
                          >
                            View Channel
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {editingChannelId && (
              <form
                onSubmit={handleSaveChannelEdit}
                className="rounded-2xl border border-[#2E7BFF]/40 bg-[#F1F5FB] dark:bg-[#0D152B] p-5 space-y-4"
              >
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-bold">Edit Channel</h2>
                  <button
                    type="button"
                    onClick={() => setEditingChannelId(null)}
                    className="p-1.5 rounded-lg hover:bg-black/5 dark:hover:bg-white/10"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold mb-1">Channel Name</label>
                    <input
                      type="text"
                      value={editChName}
                      onChange={(e) => setEditChName(e.target.value)}
                      className="w-full h-10 rounded-xl border border-[#E2E8F0] dark:border-[#1E2B4A] bg-white dark:bg-[#050914] px-3 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold mb-1">Handle</label>
                    <input
                      type="text"
                      value={editChHandle}
                      onChange={(e) => setEditChHandle(e.target.value)}
                      className="w-full h-10 rounded-xl border border-[#E2E8F0] dark:border-[#1E2B4A] bg-white dark:bg-[#050914] px-3 text-xs"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Bio</label>
                  <textarea
                    value={editChBio}
                    onChange={(e) => setEditChBio(e.target.value)}
                    rows={2}
                    className="w-full rounded-xl border border-[#E2E8F0] dark:border-[#1E2B4A] bg-white dark:bg-[#050914] px-3 py-2 text-xs"
                  />
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  <label className="min-h-[38px] px-3 rounded-xl border border-[#E2E8F0] dark:border-[#1E2B4A] bg-white dark:bg-[#050914] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer">
                    {uploadingChAvatar ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <ImageIcon className="w-3.5 h-3.5 text-[#2E7BFF]" />}
                    <span>Upload Avatar</span>
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={async (e) => {
                        const f = e.target.files?.[0];
                        if (!f || !idToken) return;
                        setUploadingChAvatar(true);
                        try {
                          const res = await uploadMediaFileApi(idToken, f);
                          setEditChAvatarUrl(res.url);
                        } finally {
                          setUploadingChAvatar(false);
                        }
                      }}
                    />
                  </label>
                  <label className="min-h-[38px] px-3 rounded-xl border border-[#E2E8F0] dark:border-[#1E2B4A] bg-white dark:bg-[#050914] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer">
                    {uploadingChBanner ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <ImageIcon className="w-3.5 h-3.5 text-[#2E7BFF]" />}
                    <span>Upload Banner</span>
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={async (e) => {
                        const f = e.target.files?.[0];
                        if (!f || !idToken) return;
                        setUploadingChBanner(true);
                        try {
                          const res = await uploadMediaFileApi(idToken, f);
                          setEditChBannerUrl(res.url);
                        } finally {
                          setUploadingChBanner(false);
                        }
                      }}
                    />
                  </label>
                </div>
                <div className="flex flex-wrap gap-2">
                  {TUBE_BANNER_PRESETS.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => {
                        setEditChBanner(p.id);
                        setEditChBannerUrl(null);
                      }}
                      className={`h-8 px-3 rounded-lg bg-gradient-to-r ${p.id} text-white text-[11px] font-semibold ${
                        editChBanner === p.id && !editChBannerUrl ? 'ring-2 ring-white ring-offset-2 ring-offset-[#0D152B]' : ''
                      }`}
                    >
                      {p.label}
                    </button>
                  ))}
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {TUBE_EMOJIS.map((em) => (
                    <button
                      key={em}
                      type="button"
                      onClick={() => setEditChEmoji(em)}
                      className={`w-9 h-9 rounded-lg text-lg border ${
                        editChEmoji === em ? 'border-[#2E7BFF] bg-[#2E7BFF]/15' : 'border-[#E2E8F0] dark:border-[#1E2B4A]'
                      }`}
                    >
                      {em}
                    </button>
                  ))}
                </div>
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setEditingChannelId(null)}
                    className="min-h-[38px] px-4 rounded-xl border border-[#E2E8F0] dark:border-[#1E2B4A] text-xs font-semibold"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={savingChannel}
                    className="min-h-[38px] px-4 rounded-xl bg-[#2E7BFF] text-white text-xs font-bold"
                  >
                    {savingChannel ? 'Saving...' : 'Save Changes'}
                  </button>
                </div>
              </form>
            )}

            {/* Create New Channel */}
            <form
              onSubmit={(e) => handleCreateChannel(e, false)}
              className="rounded-2xl border border-[#E2E8F0] dark:border-[#1E2B4A] bg-[#F1F5FB] dark:bg-[#0D152B] p-5 space-y-3"
            >
              <h2 className="text-sm font-bold">Create a New Channel</h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  type="text"
                  value={newChName}
                  onChange={(e) => setNewChName(e.target.value)}
                  placeholder="Channel name"
                  className="h-10 rounded-xl border border-[#E2E8F0] dark:border-[#1E2B4A] bg-white dark:bg-[#050914] px-3 text-xs"
                />
                <input
                  type="text"
                  value={newChHandle}
                  onChange={(e) => setNewChHandle(e.target.value)}
                  placeholder="Handle (without @)"
                  className="h-10 rounded-xl border border-[#E2E8F0] dark:border-[#1E2B4A] bg-white dark:bg-[#050914] px-3 text-xs"
                />
              </div>
              <textarea
                value={newChBio}
                onChange={(e) => setNewChBio(e.target.value)}
                rows={2}
                placeholder="Tell viewers what your channel is about..."
                className="w-full rounded-xl border border-[#E2E8F0] dark:border-[#1E2B4A] bg-white dark:bg-[#050914] px-3 py-2 text-xs"
              />
              <button
                type="submit"
                disabled={savingChannel}
                className="min-h-[40px] px-4 rounded-xl bg-[#2E7BFF] hover:bg-[#1D64E8] text-white text-xs font-bold"
              >
                {savingChannel ? 'Creating...' : 'Create Channel'}
              </button>
            </form>
          </div>
        )}

        {/* GIFTS, AI MODELS & TROPHIES TAB */}
        {tab === 'trophies' && (
          <TubeRewardsView
            idToken={idToken}
            fallbackSubscribers={stats.subscribers}
            fallbackViews={stats.views}
            onRequireSignIn={onRequireSignIn}
            onNotify={onNotify}
            onGoUpload={() => selectTab('upload')}
          />
        )}
      </div>

      {/* Edit Creation Modal */}
      {modalEditItem && (
        <div
          className="fixed inset-0 z-[130] flex items-center justify-center bg-black/75 backdrop-blur-sm p-3 sm:p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => setModalEditItem(null)}
        >
          <form
            onSubmit={handleSaveEdit}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-xl max-h-[90vh] overflow-y-auto rounded-2xl border border-[#E2E8F0] dark:border-[#1E2B4A] bg-white dark:bg-[#090F1E] p-5 space-y-3.5"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold">Edit Video Details</h3>
              <button
                type="button"
                onClick={() => setModalEditItem(null)}
                className="p-1.5 rounded-lg hover:bg-black/5 dark:hover:bg-white/10"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Title</label>
              <input
                type="text"
                value={editTitle}
                onChange={(e) => setEditTitle(e.target.value)}
                className="w-full h-10 rounded-xl border border-[#E2E8F0] dark:border-[#1E2B4A] bg-[#F1F5FB] dark:bg-[#050914] px-3 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Description</label>
              <textarea
                value={editDesc}
                onChange={(e) => setEditDesc(e.target.value)}
                rows={3}
                className="w-full rounded-xl border border-[#E2E8F0] dark:border-[#1E2B4A] bg-[#F1F5FB] dark:bg-[#050914] px-3 py-2 text-xs"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold mb-1">Category</label>
                <select
                  value={editCat}
                  onChange={(e) => setEditCat(e.target.value)}
                  className="w-full h-10 rounded-xl border border-[#E2E8F0] dark:border-[#1E2B4A] bg-[#F1F5FB] dark:bg-[#050914] px-3 text-xs"
                >
                  {UPLOAD_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Kind</label>
                <select
                  value={editKind}
                  onChange={(e) => setEditKind(e.target.value as StudioCreationKind)}
                  className="w-full h-10 rounded-xl border border-[#E2E8F0] dark:border-[#1E2B4A] bg-[#F1F5FB] dark:bg-[#050914] px-3 text-xs"
                >
                  <option value="video">Video</option>
                  <option value="game">Game</option>
                  <option value="audio">Audio</option>
                  <option value="image">Image</option>
                  <option value="prompt">Prompt</option>
                  <option value="document">Document</option>
                </select>
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Tags</label>
              <input
                type="text"
                value={editTags}
                onChange={(e) => setEditTags(e.target.value)}
                className="w-full h-10 rounded-xl border border-[#E2E8F0] dark:border-[#1E2B4A] bg-[#F1F5FB] dark:bg-[#050914] px-3 text-xs"
              />
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <label className="min-h-[36px] px-3 rounded-lg border border-[#E2E8F0] dark:border-[#1E2B4A] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer">
                <ImageIcon className="w-3.5 h-3.5 text-[#2E7BFF]" />
                <span>Replace Thumbnail</span>
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) handleSelectThumb(f, 'edit');
                  }}
                />
              </label>
              <label className="min-h-[36px] px-3 rounded-lg border border-[#E2E8F0] dark:border-[#1E2B4A] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer">
                <Upload className="w-3.5 h-3.5 text-[#2E7BFF]" />
                <span>
                  {uploadingReplaceMedia ? `Uploading ${replaceProgress}%...` : 'Replace Video / File'}
                </span>
                <input
                  type="file"
                  accept="video/*,audio/*,image/*"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) handleReplaceMediaInEdit(f);
                  }}
                />
              </label>
            </div>
            <label className="flex items-center gap-2 text-xs font-medium">
              <input
                type="checkbox"
                checked={editIsDraft}
                onChange={(e) => setEditIsDraft(e.target.checked)}
              />
              <span>Keep as Draft (uncheck to publish live)</span>
            </label>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setModalEditItem(null)}
                className="min-h-[40px] px-4 rounded-xl border border-[#E2E8F0] dark:border-[#1E2B4A] text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingEdit || uploadingReplaceMedia}
                className="min-h-[40px] px-4 rounded-xl bg-[#2E7BFF] text-white text-xs font-bold"
              >
                {savingEdit ? 'Saving...' : 'Save Changes'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
