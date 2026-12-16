import React, { useCallback, useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  AtSign,
  Camera,
  Check,
  Crown,
  Edit3,
  Loader2,
  MessageCircle,
  Palette,
  Phone,
  Plus,
  Search,
  Shield,
  ShieldCheck,
  Sparkles,
  UserCheck,
  UserMinus,
  UserPlus,
  Users,
  Video,
  X,
} from 'lucide-react';
import {
  createSocialStoryApi,
  fetchFriendsApi,
  fetchSocialStoriesApi,
  removeFriendshipApi,
  respondFriendRequestApi,
  searchPeopleApi,
  sendFriendRequestApi,
  toggleTrustedFriendApi,
  uploadMediaFileApi,
  type SocialPersonEntry,
  type SocialProfilePayload,
  type SocialStoryItem,
} from '../lib/aiClient';
import { CameraSnapModal, type CameraSnapResult } from './CameraSnapModal';
import { playUiSound } from '../lib/soundEffects';

interface SocialFriendsPanelProps {
  idToken: string | null;
  socialProfile: SocialProfilePayload | null;
  onOpenUsernameModal: () => void;
  onRequireSignIn: () => void;
  onStartDirectChat: (targetUid: string, callMode?: 'voice' | 'video' | null) => Promise<void>;
  onNotify: (kind: 'ok' | 'err', text: string) => void;
  onFriendsLoaded?: (friends: SocialPersonEntry[]) => void;
  onOpenPlusBenefits?: () => void;
  onOpenThemeCustomizer?: () => void;
}

const STORY_GRADIENTS = [
  { id: 'royal', label: 'Blue-Purple', value: 'from-[#2E7BFF] via-[#6D4AFF] to-[#9333EA]' },
  { id: 'trusted', label: 'Trusted Aura', value: 'from-emerald-500 via-indigo-600 to-purple-700' },
  { id: 'neon', label: 'Neon Dusk', value: 'from-cyan-500 via-blue-600 to-fuchsia-600' },
  { id: 'midnight', label: 'Cosmic', value: 'from-slate-900 via-indigo-800 to-violet-700' },
];

export const SocialFriendsPanel: React.FC<SocialFriendsPanelProps> = ({
  idToken,
  socialProfile,
  onOpenUsernameModal,
  onRequireSignIn,
  onStartDirectChat,
  onNotify,
  onFriendsLoaded,
  onOpenPlusBenefits,
  onOpenThemeCustomizer,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<SocialPersonEntry[]>([]);
  const [searching, setSearching] = useState(false);

  const [friends, setFriends] = useState<SocialPersonEntry[]>([]);
  const [trustedFriends, setTrustedFriends] = useState<SocialPersonEntry[]>([]);
  const [incomingRequests, setIncomingRequests] = useState<SocialPersonEntry[]>([]);
  const [outgoingRequests, setOutgoingRequests] = useState<SocialPersonEntry[]>([]);
  const [loadingFriends, setLoadingFriends] = useState(false);

  const [stories, setStories] = useState<SocialStoryItem[]>([]);
  const [viewingStory, setViewingStory] = useState<SocialStoryItem | null>(null);
  const [showStoryComposer, setShowStoryComposer] = useState(false);
  const [storyCaption, setStoryCaption] = useState('');
  const [storyGradient, setStoryGradient] = useState(STORY_GRADIENTS[0].value);
  const [storyTrustedOnly, setStoryTrustedOnly] = useState(false);
  const [storyMediaUrl, setStoryMediaUrl] = useState<string | null>(null);
  const [storyCameraOpen, setStoryCameraOpen] = useState(false);
  const [postingStory, setPostingStory] = useState(false);
  const [busyUid, setBusyUid] = useState<string | null>(null);

  const loadSocialGraph = useCallback(async () => {
    if (!idToken) return;
    setLoadingFriends(true);
    try {
      const [friendsData, storiesData] = await Promise.all([
        fetchFriendsApi(idToken),
        fetchSocialStoriesApi(idToken),
      ]);
      setFriends(friendsData.friends);
      setTrustedFriends(friendsData.trustedFriends);
      setIncomingRequests(friendsData.incomingRequests);
      setOutgoingRequests(friendsData.outgoingRequests);
      setStories(storiesData);
      onFriendsLoaded?.(friendsData.friends);
    } catch (err) {
      onNotify('err', err instanceof Error ? err.message : 'Unable to load social hub.');
    } finally {
      setLoadingFriends(false);
    }
  }, [idToken, onNotify, onFriendsLoaded]);

  const runSearch = useCallback(
    async (query: string) => {
      if (!idToken) return;
      setSearching(true);
      try {
        const res = await searchPeopleApi(idToken, query);
        setSearchResults(res);
      } catch (err) {
        onNotify('err', err instanceof Error ? err.message : 'Search failed.');
      } finally {
        setSearching(false);
      }
    },
    [idToken, onNotify]
  );

  useEffect(() => {
    if (!idToken) return;
    void loadSocialGraph();
  }, [idToken, loadSocialGraph]);

  useEffect(() => {
    if (!idToken) return;
    const t = window.setTimeout(() => {
      void runSearch(searchQuery);
    }, 240);
    return () => window.clearTimeout(t);
  }, [idToken, searchQuery, runSearch]);

  const handleAddFriend = async (targetUid: string) => {
    if (!idToken) return;
    setBusyUid(targetUid);
    try {
      const res = await sendFriendRequestApi(idToken, targetUid);
      playUiSound('pop');
      onNotify(
        'ok',
        res.status === 'accepted'
          ? 'You are now Friends! You can chat, call, or mark as a Trusted Friend.'
          : 'Friend request sent!'
      );
      await Promise.all([loadSocialGraph(), runSearch(searchQuery)]);
    } catch (err) {
      onNotify('err', err instanceof Error ? err.message : 'Could not send request.');
    } finally {
      setBusyUid(null);
    }
  };

  const handleRespondRequest = async (requesterUid: string, action: 'accept' | 'decline') => {
    if (!idToken) return;
    setBusyUid(requesterUid);
    try {
      await respondFriendRequestApi(idToken, requesterUid, action);
      playUiSound(action === 'accept' ? 'success' : 'click');
      onNotify('ok', action === 'accept' ? 'Friend request accepted!' : 'Friend request declined.');
      await Promise.all([loadSocialGraph(), runSearch(searchQuery)]);
    } catch (err) {
      onNotify('err', err instanceof Error ? err.message : 'Could not update request.');
    } finally {
      setBusyUid(null);
    }
  };

  const handleToggleTrusted = async (targetUid: string) => {
    if (!idToken) return;
    setBusyUid(targetUid);
    try {
      const res = await toggleTrustedFriendApi(idToken, targetUid);
      playUiSound('success');
      onNotify(
        'ok',
        res.isTrustedFriend
          ? 'Added to your Trusted Friends circle! They can now see your Trusted Stories.'
          : 'Removed from Trusted Friends.'
      );
      await Promise.all([loadSocialGraph(), runSearch(searchQuery)]);
    } catch (err) {
      onNotify('err', err instanceof Error ? err.message : 'Could not update Trusted Friend.');
    } finally {
      setBusyUid(null);
    }
  };

  const handleRemoveFriend = async (targetUid: string) => {
    if (!idToken) return;
    setBusyUid(targetUid);
    try {
      await removeFriendshipApi(idToken, targetUid);
      onNotify('ok', 'Removed from friends list.');
      await Promise.all([loadSocialGraph(), runSearch(searchQuery)]);
    } catch (err) {
      onNotify('err', err instanceof Error ? err.message : 'Could not remove friend.');
    } finally {
      setBusyUid(null);
    }
  };

  const handleStorySnap = async (snap: CameraSnapResult) => {
    if (!idToken) return;
    try {
      const uploaded = await uploadMediaFileApi(idToken, snap.file);
      setStoryMediaUrl(uploaded.url);
      if (snap.caption) setStoryCaption(snap.caption);
      setShowStoryComposer(true);
    } catch (err) {
      onNotify('err', err instanceof Error ? err.message : 'Could not upload story photo.');
    }
  };

  const handlePostStory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!idToken) return;
    if (!storyCaption.trim() && !storyMediaUrl) {
      onNotify('err', 'Add a photo or text to share your 24-hour story.');
      return;
    }
    setPostingStory(true);
    try {
      const created = await createSocialStoryApi({
        idToken,
        caption: storyCaption.trim(),
        mediaUrl: storyMediaUrl,
        bgGradient: storyGradient,
        trustedOnly: storyTrustedOnly,
      });
      setStories((prev) => [created, ...prev]);
      setStoryCaption('');
      setStoryMediaUrl(null);
      setStoryTrustedOnly(false);
      setShowStoryComposer(false);
      playUiSound('success');
      onNotify(
        'ok',
        created.trustedOnly
          ? '24-hour Story shared exclusively with your Trusted Friends!'
          : '24-hour Story published!'
      );
    } catch (err) {
      onNotify('err', err instanceof Error ? err.message : 'Could not post story.');
    } finally {
      setPostingStory(false);
    }
  };

  if (!idToken) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center p-8 text-center space-y-4">
        <div className="w-16 h-16 rounded-3xl bg-gradient-to-br from-[#2E7BFF] via-[#6D4AFF] to-[#9333EA] flex items-center justify-center text-white shadow-[0_12px_36px_rgba(109,74,255,0.45)]">
          <AtSign className="w-8 h-8" />
        </div>
        <div className="space-y-1">
          <h3 className="text-lg font-extrabold">Claim Your Unique @Username &amp; Connect</h3>
          <p className="text-xs text-slate-500 dark:text-[#9AB0D8] max-w-md">
            Sign in to reserve your unique @handle, search friends by @username or display name, start private 1-on-1 Voice &amp; Video Calls, share 24h Stories, and build your Trusted Friends circle.
          </p>
        </div>
        <button
          type="button"
          onClick={onRequireSignIn}
          className="px-6 h-10 rounded-xl bg-gradient-to-r from-[#2E7BFF] via-[#6D4AFF] to-[#9333EA] text-white text-xs font-bold shadow-lg hover:brightness-110 transition"
        >
          Sign In to Unlock Social Hub
        </button>
      </div>
    );
  }

  return (
    <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-5">
      {/* Your Unique @Username Profile Banner */}
      <div className="rounded-2xl border border-indigo-400/35 bg-gradient-to-r from-[#2E7BFF]/15 via-[#6D4AFF]/15 to-[#9333EA]/15 p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-[#2E7BFF] via-[#6D4AFF] to-[#9333EA] text-white font-black text-lg flex items-center justify-center shadow-lg shrink-0">
            {(socialProfile?.displayName || 'A').slice(0, 1).toUpperCase()}
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="font-bold text-sm sm:text-base truncate">
                {socialProfile?.displayName || 'APEXNOVA Member'}
              </span>
              {socialProfile?.username ? (
                <span className="px-2 py-0.5 rounded-full bg-gradient-to-r from-[#2E7BFF] to-[#9333EA] text-white text-[11px] font-bold">
                  @{socialProfile.username}
                </span>
              ) : (
                <span className="px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-400 text-[11px] font-bold">
                  No @username yet
                </span>
              )}
              {socialProfile?.isOfficialFounder && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-500/20 border border-amber-400/40 text-amber-300 text-[10px] font-bold">
                  <Crown className="w-3 h-3" /> Founder
                </span>
              )}
            </div>
            <p className="text-xs text-slate-600 dark:text-indigo-200/80 truncate mt-0.5">
              {socialProfile?.statusNote
                ? `Note: ${socialProfile.statusNote}`
                : 'Add a live status note or share your @username so friends can find & call you!'}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {onOpenThemeCustomizer && (
            <button
              type="button"
              onClick={onOpenThemeCustomizer}
              className="h-9 px-3 rounded-xl border border-indigo-400/35 bg-white/75 dark:bg-[#0D162C] text-slate-700 dark:text-indigo-200 text-xs font-bold inline-flex items-center gap-1.5 hover:border-[#2E7BFF] transition"
            >
              <Palette className="w-3.5 h-3.5 text-[#2E7BFF]" />
              <span>Theme &amp; Wallpaper</span>
            </button>
          )}
          {onOpenPlusBenefits && (
            <button
              type="button"
              onClick={onOpenPlusBenefits}
              className="h-9 px-3 rounded-xl border border-emerald-500/40 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 text-xs font-bold inline-flex items-center gap-1.5 hover:bg-emerald-500/20 transition"
            >
              <Crown className="w-3.5 h-3.5" />
              <span>Explore Plus Benefits</span>
            </button>
          )}
          <button
            type="button"
            onClick={onOpenUsernameModal}
            className="h-9 px-3.5 rounded-xl bg-gradient-to-r from-[#2E7BFF] via-[#6D4AFF] to-[#9333EA] text-white text-xs font-bold inline-flex items-center gap-1.5 shadow hover:brightness-110 transition shrink-0"
          >
            <Edit3 className="w-3.5 h-3.5" />
            <span>{socialProfile?.username ? 'Edit @Username & Note' : 'Claim @Username'}</span>
          </button>
        </div>
      </div>

      {/* 24-Hour Stories Strip (Public & Trusted Friends Only) */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-[#6D4AFF]" />
            <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-600 dark:text-indigo-200">
              24-Hour Stories ({stories.length})
            </h3>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setStoryCameraOpen(true)}
              className="h-8 px-3 rounded-xl bg-gradient-to-r from-[#2E7BFF] to-[#9333EA] text-white text-[11px] font-bold inline-flex items-center gap-1 shadow hover:brightness-110"
            >
              <Camera className="w-3.5 h-3.5" />
              <span>Snap Story</span>
            </button>
            <button
              type="button"
              onClick={() => setShowStoryComposer((v) => !v)}
              className="h-8 px-3 rounded-xl border border-indigo-400/35 bg-indigo-500/10 text-indigo-600 dark:text-indigo-200 text-[11px] font-bold inline-flex items-center gap-1"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Text Story</span>
            </button>
          </div>
        </div>

        {showStoryComposer && (
          <form
            onSubmit={handlePostStory}
            className="rounded-2xl border border-indigo-400/35 bg-indigo-500/8 p-3.5 space-y-3"
          >
            {storyMediaUrl && (
              <div className="relative w-32 h-32 rounded-xl overflow-hidden border border-indigo-400/40">
                <img src={storyMediaUrl} alt="Story snap" className="w-full h-full object-cover" />
                <button
                  type="button"
                  onClick={() => setStoryMediaUrl(null)}
                  className="absolute top-1 right-1 p-1 rounded-full bg-black/70 text-white"
                >
                  <X className="w-3 h-3" />
                </button>
              </div>
            )}
            <input
              type="text"
              value={storyCaption}
              onChange={(e) => setStoryCaption(e.target.value.slice(0, 280))}
              placeholder="Share a quick update, vibe, or @mention..."
              className="w-full h-10 px-3.5 rounded-xl bg-white dark:bg-[#0B1226] border border-indigo-400/30 text-xs focus:outline-none focus:border-[#6D4AFF]"
            />
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 flex-wrap">
                {STORY_GRADIENTS.map((g) => (
                  <button
                    key={g.id}
                    type="button"
                    onClick={() => setStoryGradient(g.value)}
                    className={`px-2.5 py-1 rounded-lg text-[10px] font-bold text-white bg-gradient-to-r ${g.value} border ${
                      storyGradient === g.value ? 'border-white scale-105' : 'border-transparent opacity-70'
                    }`}
                  >
                    {g.label}
                  </button>
                ))}
              </div>
              <label className="inline-flex items-center gap-1.5 text-xs font-semibold cursor-pointer text-emerald-600 dark:text-emerald-300">
                <input
                  type="checkbox"
                  checked={storyTrustedOnly}
                  onChange={(e) => setStoryTrustedOnly(e.target.checked)}
                  className="rounded accent-emerald-500"
                />
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>Trusted Friends Only</span>
              </label>
              <button
                type="submit"
                disabled={postingStory}
                className="h-8 px-4 rounded-xl bg-gradient-to-r from-[#2E7BFF] via-[#6D4AFF] to-[#9333EA] text-white text-xs font-bold inline-flex items-center gap-1.5"
              >
                {postingStory && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>Publish 24h Story</span>
              </button>
            </div>
          </form>
        )}

        <div className="flex items-center gap-3 overflow-x-auto pb-1 no-scrollbar">
          {stories.length === 0 ? (
            <div className="text-xs text-slate-500 dark:text-indigo-200/60 py-2">
              No active stories yet — snap a photo or drop a text story for your friends!
            </div>
          ) : (
            stories.map((st) => (
              <button
                key={st.id}
                type="button"
                onClick={() => {
                  playUiSound('pop');
                  setViewingStory(st);
                }}
                className="shrink-0 flex flex-col items-center gap-1.5 group w-[78px]"
              >
                <div
                  className={`w-16 h-16 rounded-2xl p-[2.5px] transition group-hover:scale-105 ${
                    st.trustedOnly
                      ? 'bg-gradient-to-tr from-emerald-400 via-[#6D4AFF] to-[#9333EA] shadow-[0_0_18px_rgba(16,185,129,0.45)]'
                      : 'bg-gradient-to-tr from-[#2E7BFF] via-[#6D4AFF] to-[#9333EA] shadow-[0_0_18px_rgba(109,74,255,0.4)]'
                  }`}
                >
                  <div
                    className={`w-full h-full rounded-[13px] overflow-hidden flex items-center justify-center text-white text-xs font-bold bg-gradient-to-br ${st.bgGradient} relative`}
                  >
                    {st.mediaUrl ? (
                      <img src={st.mediaUrl} alt={st.authorName} className="w-full h-full object-cover" />
                    ) : (
                      <span className="px-1.5 text-[10px] text-center line-clamp-2 leading-tight">
                        {st.caption}
                      </span>
                    )}
                    {st.trustedOnly && (
                      <span className="absolute bottom-0.5 right-0.5 w-4 h-4 rounded-full bg-emerald-500 flex items-center justify-center shadow">
                        <ShieldCheck className="w-2.5 h-2.5 text-white" />
                      </span>
                    )}
                  </div>
                </div>
                <span className="text-[11px] font-semibold truncate w-full text-center">
                  {st.authorUsername ? `@${st.authorUsername}` : st.authorName}
                </span>
              </button>
            ))
          )}
        </div>
      </div>

      {/* Live Search by @Username or Display Name */}
      <div className="space-y-3">
        <div className="relative">
          <Search className="w-4 h-4 text-indigo-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by @username (e.g. @apexnovacreator) or main name to Chat, Call, or Add Friend..."
            className="w-full h-11 pl-10 pr-10 rounded-2xl border border-indigo-400/35 bg-white dark:bg-[#0D142B] text-xs sm:text-sm focus:outline-none focus:border-[#6D4AFF] focus:ring-2 focus:ring-[#6D4AFF]/25"
          />
          {searching && (
            <Loader2 className="w-4 h-4 text-indigo-400 animate-spin absolute right-3.5 top-1/2 -translate-y-1/2" />
          )}
        </div>

        {/* Incoming Friend Requests */}
        {incomingRequests.length > 0 && (
          <div className="rounded-2xl border border-violet-500/35 bg-violet-500/10 p-3.5 space-y-2.5">
            <div className="text-xs font-extrabold uppercase tracking-wider text-violet-600 dark:text-violet-300">
              Incoming Friend Requests ({incomingRequests.length})
            </div>
            <div className="space-y-2">
              {incomingRequests.map((reqUser) => (
                <div
                  key={reqUser.uid}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-white/80 dark:bg-[#0B1226] p-2.5 border border-violet-400/25"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-bold flex items-center gap-1.5">
                      <span>{reqUser.displayName}</span>
                      {reqUser.username && (
                        <span className="text-indigo-500 dark:text-indigo-300 font-semibold">
                          @{reqUser.username}
                        </span>
                      )}
                    </div>
                    {reqUser.statusNote && (
                      <div className="text-[11px] text-slate-500 truncate">{reqUser.statusNote}</div>
                    )}
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={busyUid === reqUser.uid}
                      onClick={() => void handleRespondRequest(reqUser.uid, 'accept')}
                      className="h-8 px-3 rounded-lg bg-gradient-to-r from-[#2E7BFF] to-[#9333EA] text-white text-xs font-bold inline-flex items-center gap-1"
                    >
                      <Check className="w-3.5 h-3.5" /> Accept
                    </button>
                    <button
                      type="button"
                      disabled={busyUid === reqUser.uid}
                      onClick={() => void handleRespondRequest(reqUser.uid, 'decline')}
                      className="h-8 px-2.5 rounded-lg bg-slate-200 dark:bg-white/10 text-xs font-semibold"
                    >
                      Decline
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Trusted Friends Circle */}
        {trustedFriends.length > 0 && (
          <div className="space-y-2">
            <div className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-emerald-600 dark:text-emerald-300">
              <ShieldCheck className="w-4 h-4" />
              <span>Trusted Friends Circle ({trustedFriends.length})</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {trustedFriends.map((person) => (
                <PersonSocialCard
                  key={`trusted-${person.uid}`}
                  person={{ ...person, friendshipStatus: 'accepted' }}
                  busy={busyUid === person.uid}
                  onChat={() => void onStartDirectChat(person.uid, null)}
                  onVoiceCall={() => void onStartDirectChat(person.uid, 'voice')}
                  onVideoCall={() => void onStartDirectChat(person.uid, 'video')}
                  onAddFriend={() => void handleAddFriend(person.uid)}
                  onToggleTrusted={() => void handleToggleTrusted(person.uid)}
                  onRemove={() => void handleRemoveFriend(person.uid)}
                />
              ))}
            </div>
          </div>
        )}

        {/* Friends List */}
        {friends.length > 0 && (
          <div className="space-y-2">
            <div className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-slate-600 dark:text-indigo-200">
              <Users className="w-4 h-4 text-[#2E7BFF]" />
              <span>All Friends ({friends.length})</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {friends.map((person) => (
                <PersonSocialCard
                  key={`friend-${person.uid}`}
                  person={{ ...person, friendshipStatus: 'accepted' }}
                  busy={busyUid === person.uid}
                  onChat={() => void onStartDirectChat(person.uid, null)}
                  onVoiceCall={() => void onStartDirectChat(person.uid, 'voice')}
                  onVideoCall={() => void onStartDirectChat(person.uid, 'video')}
                  onAddFriend={() => void handleAddFriend(person.uid)}
                  onToggleTrusted={() => void handleToggleTrusted(person.uid)}
                  onRemove={() => void handleRemoveFriend(person.uid)}
                />
              ))}
            </div>
          </div>
        )}

        {/* People Directory / Search Results */}
        <div className="space-y-2">
          <div className="flex items-center justify-between text-xs font-extrabold uppercase tracking-wider text-slate-600 dark:text-indigo-200">
            <span>
              {searchQuery.trim()
                ? `Search Results for "${searchQuery.trim()}" (${searchResults.length})`
                : `Discover People on APEXNOVA (${searchResults.length})`}
            </span>
            {outgoingRequests.length > 0 && (
              <span className="text-[11px] font-semibold text-indigo-400">
                {outgoingRequests.length} pending sent
              </span>
            )}
          </div>

          {loadingFriends && searchResults.length === 0 ? (
            <div className="py-8 flex justify-center">
              <Loader2 className="w-6 h-6 animate-spin text-[#6D4AFF]" />
            </div>
          ) : searchResults.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-indigo-400/30 p-6 text-center text-xs text-slate-500 dark:text-indigo-200/70">
              No matching users found yet. Invite friends with your referral link so they appear here!
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {searchResults.map((person) => (
                <PersonSocialCard
                  key={`search-${person.uid}`}
                  person={person}
                  busy={busyUid === person.uid}
                  onChat={() => void onStartDirectChat(person.uid, null)}
                  onVoiceCall={() => void onStartDirectChat(person.uid, 'voice')}
                  onVideoCall={() => void onStartDirectChat(person.uid, 'video')}
                  onAddFriend={() => void handleAddFriend(person.uid)}
                  onToggleTrusted={() => void handleToggleTrusted(person.uid)}
                  onRemove={() => void handleRemoveFriend(person.uid)}
                />
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Story Viewer Lightbox */}
      <AnimatePresence>
        {viewingStory && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setViewingStory(null)}
            className="fixed inset-0 z-[130] bg-black/85 backdrop-blur-md flex items-center justify-center p-4"
          >
            <motion.div
              initial={{ scale: 0.92, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.92, opacity: 0 }}
              onClick={(e) => e.stopPropagation()}
              className={`relative w-full max-w-sm aspect-[9/14] rounded-3xl overflow-hidden bg-gradient-to-br ${viewingStory.bgGradient} text-white shadow-[0_24px_80px_rgba(109,74,255,0.55)] border border-white/25 flex flex-col justify-between p-5`}
            >
              {viewingStory.mediaUrl && (
                <img
                  src={viewingStory.mediaUrl}
                  alt={viewingStory.authorName}
                  className="absolute inset-0 w-full h-full object-cover"
                />
              )}
              <div className="absolute inset-0 bg-gradient-to-b from-black/55 via-transparent to-black/75 pointer-events-none" />
              <div className="relative flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-sm font-black truncate">{viewingStory.authorName}</div>
                  <div className="text-[11px] text-white/80 flex items-center gap-1.5">
                    {viewingStory.authorUsername && <span>@{viewingStory.authorUsername}</span>}
                    {viewingStory.trustedOnly && (
                      <span className="px-1.5 py-0.5 rounded-full bg-emerald-500/80 text-[10px] font-bold inline-flex items-center gap-0.5">
                        <ShieldCheck className="w-2.5 h-2.5" /> Trusted Only
                      </span>
                    )}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setViewingStory(null)}
                  className="p-1.5 rounded-full bg-black/45 hover:bg-black/70"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="relative text-center my-auto px-2">
                {viewingStory.caption && (
                  <p className="text-lg font-extrabold leading-snug drop-shadow-[0_2px_10px_rgba(0,0,0,0.8)]">
                    {viewingStory.caption}
                  </p>
                )}
              </div>
              <div className="relative text-[11px] text-white/75 text-center">
                Expires {new Date(viewingStory.expiresAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      <CameraSnapModal
        open={storyCameraOpen}
        onClose={() => setStoryCameraOpen(false)}
        onCapture={(snap) => void handleStorySnap(snap)}
        title="Snap a 24-Hour Story"
        submitLabel="Use Photo in Story"
      />
    </div>
  );
};

const PersonSocialCard: React.FC<{
  person: SocialPersonEntry;
  busy: boolean;
  onChat: () => void;
  onVoiceCall: () => void;
  onVideoCall: () => void;
  onAddFriend: () => void;
  onToggleTrusted: () => void;
  onRemove: () => void;
}> = ({
  person,
  busy,
  onChat,
  onVoiceCall,
  onVideoCall,
  onAddFriend,
  onToggleTrusted,
  onRemove,
}) => {
  const isFriend = person.friendshipStatus === 'accepted';
  const isPendingOut = person.friendshipStatus === 'pending_outgoing';

  return (
    <div
      className={`rounded-2xl border p-3.5 transition ${
        person.isTrustedFriend
          ? 'border-emerald-400/45 bg-gradient-to-br from-emerald-500/8 via-indigo-500/10 to-purple-500/10'
          : 'border-indigo-400/25 bg-white dark:bg-[#0D142B] hover:border-[#6D4AFF]/60'
      }`}
    >
      <div className="flex items-start justify-between gap-2.5">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="relative shrink-0">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#2E7BFF] via-[#6D4AFF] to-[#9333EA] text-white font-black text-sm flex items-center justify-center shadow">
              {(person.displayName || 'U').slice(0, 1).toUpperCase()}
            </div>
            <span
              className={`absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full border-2 border-white dark:border-[#0D142B] ${
                person.isOnline ? 'bg-emerald-400' : 'bg-slate-400'
              }`}
              title={person.isOnline ? 'Online now' : 'Offline'}
            />
          </div>
          <div className="min-w-0">
            <div className="text-xs sm:text-sm font-bold flex items-center gap-1.5 flex-wrap">
              <span className="truncate">{person.displayName}</span>
              {person.isOfficial && <Crown className="w-3.5 h-3.5 text-amber-400 shrink-0" />}
              {person.isTrustedFriend && (
                <span className="px-1.5 py-0.5 rounded-full bg-emerald-500/20 text-emerald-500 dark:text-emerald-300 text-[10px] font-bold inline-flex items-center gap-0.5">
                  <ShieldCheck className="w-2.5 h-2.5" /> Trusted
                </span>
              )}
            </div>
            <div className="text-[11px] font-semibold text-indigo-500 dark:text-indigo-300 truncate">
              {person.username ? `@${person.username}` : 'No @handle yet'}
              {person.isOnline ? ' · Online' : ''}
            </div>
            {(person.statusNote || person.bio) && (
              <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                {person.statusNote || person.bio}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Action Row: Separate 1-on-1 Chat, Voice Call, Video Call, Friend & Trusted Toggle */}
      <div className="mt-3 flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          onClick={onChat}
          className="h-8 px-2.5 rounded-lg bg-gradient-to-r from-[#2E7BFF] to-[#6D4AFF] text-white text-[11px] font-bold inline-flex items-center gap-1 hover:brightness-110"
        >
          <MessageCircle className="w-3.5 h-3.5" />
          <span>Chat</span>
        </button>
        <button
          type="button"
          onClick={onVoiceCall}
          className="h-8 px-2.5 rounded-lg bg-emerald-500/15 border border-emerald-500/35 text-emerald-600 dark:text-emerald-300 text-[11px] font-bold inline-flex items-center gap-1 hover:bg-emerald-500/25"
          title="Start private 1-on-1 Voice Call"
        >
          <Phone className="w-3.5 h-3.5" />
          <span>Call</span>
        </button>
        <button
          type="button"
          onClick={onVideoCall}
          className="h-8 px-2.5 rounded-lg bg-purple-500/15 border border-purple-500/35 text-purple-600 dark:text-purple-300 text-[11px] font-bold inline-flex items-center gap-1 hover:bg-purple-500/25"
          title="Start private 1-on-1 Video Call"
        >
          <Video className="w-3.5 h-3.5" />
          <span>Video</span>
        </button>

        {isFriend ? (
          <>
            <button
              type="button"
              disabled={busy}
              onClick={onToggleTrusted}
              className={`h-8 px-2.5 rounded-lg text-[11px] font-bold inline-flex items-center gap-1 border transition ${
                person.isTrustedFriend
                  ? 'bg-emerald-500 text-white border-emerald-400'
                  : 'border-indigo-400/35 text-indigo-600 dark:text-indigo-200 hover:bg-indigo-500/15'
              }`}
              title="Toggle Trusted Friend status"
            >
              {person.isTrustedFriend ? (
                <ShieldCheck className="w-3.5 h-3.5" />
              ) : (
                <Shield className="w-3.5 h-3.5" />
              )}
              <span>{person.isTrustedFriend ? 'Trusted' : 'Trust'}</span>
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={onRemove}
              className="h-8 px-2 rounded-lg text-slate-400 hover:text-rose-400 hover:bg-rose-500/10"
              title="Remove Friend"
            >
              <UserMinus className="w-3.5 h-3.5" />
            </button>
          </>
        ) : isPendingOut ? (
          <span className="h-8 px-2.5 rounded-lg bg-indigo-500/15 text-indigo-400 text-[11px] font-semibold inline-flex items-center gap-1">
            <UserCheck className="w-3.5 h-3.5" /> Requested
          </span>
        ) : (
          <button
            type="button"
            disabled={busy}
            onClick={onAddFriend}
            className="h-8 px-2.5 rounded-lg border border-indigo-400/40 bg-indigo-500/15 text-indigo-600 dark:text-indigo-200 text-[11px] font-bold inline-flex items-center gap-1 hover:bg-indigo-500/25"
          >
            <UserPlus className="w-3.5 h-3.5" />
            <span>Add Friend</span>
          </button>
        )}
      </div>
    </div>
  );
};
