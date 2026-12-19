import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertTriangle,
  ArrowLeft,
  AtSign,
  Ban,
  Bell,
  BellOff,
  Camera,
  CameraOff,
  Check,
  CheckCheck,
  CheckCircle2,
  Clock,
  Copy,
  CornerUpLeft,
  Crown,
  Edit3,
  Eye,
  EyeOff,
  Flag,
  Gift,
  Heart,
  Image,
  Info,
  Languages,
  Link2,
  Loader2,
  LogOut,
  Maximize2,
  Megaphone,
  MessageSquare,
  Mic,
  MicOff,
  Minimize2,
  Palette,
  Paperclip,
  Phone,
  PhoneCall,
  PhoneOff,
  Pin,
  Plus,
  RefreshCw,
  Search,
  Send,
  Share2,
  Shield,
  Signal,
  SlidersHorizontal,
  Smile,
  Sparkles,
  Star,
  Trash2,
  UserPlus,
  Users,
  Video,
  WifiOff,
  X,
} from 'lucide-react';
import { MOTION_MODAL_BACKDROP, MOTION_MODAL_PANEL } from './MotionPrimitives';
import { playUiSound } from '../lib/soundEffects';
import { wsUrl as resolveWsUrl } from '../lib/apiBase';
import {
  enablePhonePushNotifications,
  getPushSupportStatus,
  sendTestPhonePushApi,
} from '../lib/pushNotifications';
import { CameraSnapModal, type CameraSnapResult } from './CameraSnapModal';
import {
  QUICK_REACTIONS,
  StickerCardRenderer,
  StickerGifStudio,
  parseStickerPayload,
  serializeStickerPayload,
  type StickerPayloadData,
} from './StickerGifStudio';
import { SocialFriendsPanel } from './SocialFriendsPanel';
import {
  addServerMemberApi,
  blockUserApi,
  claimFreeRewardApi,
  createChatServerApi,
  deleteServerMessageApi,
  fetchAnnouncements,
  fetchBlockedUsersApi,
  fetchChatServers,
  fetchCommsCallHistory,
  fetchCommsIceConfig,
  fetchCommsPreferences,
  fetchRewardStatusApi,
  fetchServerMessagesApi,
  fetchSharedShowcase,
  joinChatServerApi,
  markServerReadApi,
  openDirectMessageApi,
  publishAnnouncement,
  publishSharedShowcase,
  reactToServerMessageApi,
  registerReferralCodeApi,
  removeAnnouncement,
  removeOrLeaveServerMemberApi,
  removeSharedShowcase,
  reportUserApi,
  saveCommsPreferences,
  sendServerMessageApi,
  submitRewardFeedbackApi,
  toggleLikeSharedShowcase,
  toggleServerMuteApi,
  translateMessageTextApi,
  unblockUserApi,
  updateServerDetailsApi,
  updateServerMemberRoleApi,
  uploadMediaFileApi,
  type AnnouncementItem,
  type ChatServerMessageItem,
  type ChatServerSummary,
  type CommsCallHistoryItem,
  type CommsPreferences,
  type RewardStatusPayload,
  type SharedShowcaseItem,
  type SocialPersonEntry,
  type SocialProfilePayload,
} from '../lib/aiClient';

const PERSUASIVE_LAUNCH_ANNOUNCEMENT_TITLE =
  '🚀 ApexNova AI GOATED EDITION IS LIVE — Real Phone Call Ringtones, Live Google Maps in AI Chat, ApexNova Studio & Safe Creator Universe!';

const PERSUASIVE_LAUNCH_ANNOUNCEMENT_BODY = `🔥 ApexNova AI IS FINALLY LIVE — IN OUR SIGNATURE ELECTRIC BLUE-PURPLE-PINK EDITION — AND IT DOES EVERYTHING NO OTHER AI CAN! 💙💜💖

Why juggle 6 separate apps when you can have Ultra-Fast Next-Gen AI, WhatsApp & Instagram-level Social Messaging/Calling with REAL Phone Ringtones, Live Google Maps inside Chat, and ApexNova Studio in ONE free platform?

✨ WHAT MAKES ApexNova AI UNSTOPPABLE:
🔔 NEW! Real Phone Push Alerts, Call Ringtones & AI Answer Ding — Get a crisp celebratory ding + phone alert the instant AI finishes building your game/answer! Receive REAL incoming call ringtones, live messages & Official ApexNova AI Updates directly on your phone even when the app is closed!
🎬 NEW! ApexNova Studio (Upload Anything + Advanced Search + 8-Strike Safety Shield) — Upload Videos (with End Screens, Tags & Descriptions), Playable HTML5 Games, Images, Audio, Documents, Code & Prompts — made anywhere! Discover & watch with powerful Advanced Search while our zero-tolerance safety shield blocks nudity/NSFW/harmful uploads (8 flags = permanent Studio ban)!
🗺️ NEW! Live Google Maps Directly Inside AI Chat — Ask for restaurants, hotels, directions, or toggle Maps / type /map right inside AI Chat to get an interactive Google Map with pins, ratings & 1-tap Directions!
🆔 Unique @Usernames + People Search + Friends & Trusted Friends — Claim your exclusive @handle (like @apexnovacreator!), add Friends & Trusted Friends, post 24h Stories & Status Notes, and jump into private 1-on-1 Direct Chats, Voice Calls, or Video Calls!
📸 WhatsApp-Style Camera Snap, Emojis, Global Slang, GIFs, Custom Stickers & 1-Click Translate — Click live photos straight inside AI or friend chats, react with emojis, tag @friends, and translate any message into 8+ languages!
🎨 True Obsidian Carbon OLED & Deep Nebula Galaxy Themes + Offline Edge AI + Unlimited MB/GB File Attachments + Infinite Creator Channels!

🎁 FREE LAUNCH REWARD: Invite 2–3 friends online, stay active for 20 minutes, and drop a 5-star review inside the Live Hub to unlock a FREE 7-Day Pro Pass + 500 Bonus Credits!

👉 Enable Phone Alerts, claim your unique @username, explore ApexNova Studio, and follow @apexnovacreator today! 💙💜💖`;

export type MultiplayerTab = 'friends' | 'servers' | 'calls' | 'privacy' | 'announcements' | 'showcase' | 'rewards';

interface MultiplayerHubModalProps {
  open: boolean;
  initialTab?: MultiplayerTab;
  onClose: () => void;
  idToken: string | null;
  currentUid: string | null;
  currentDisplayName: string;
  socialProfile?: SocialProfilePayload | null;
  onOpenUsernameModal?: () => void;
  isOwnerAdmin: boolean;
  onRequireSignIn: () => void;
  onUsePromptInChat: (prompt: string) => void;
  currentConversation?: {
    title: string;
    messages: Array<{ role: 'user' | 'assistant'; content: string }>;
  } | null;
  pendingJoinServerCode?: string | null;
  onConsumedJoinServerCode?: () => void;
  pendingOpenServerId?: string | null;
  pendingAutoAnswerCallMode?: 'audio' | 'video' | null;
  onConsumedOpenServer?: () => void;
  chatWallpaperStyle?: React.CSSProperties;
  onOpenPlusBenefits?: () => void;
  onOpenThemeCustomizer?: () => void;
}

const SHOWCASE_CATEGORIES = ['All', 'Coding', 'Creative', 'Study', 'Business', 'General'];
const SERVER_EMOJIS = ['🚀', '⚡', '🎮', '🧠', '🎨', '💻', '🌍', '🔥'];
const REACTION_CANDIDATES = ['👍', '❤️', '🔥', '😂', '🚀', '✨', '😮', '🎉', '👏', '🙏', '💯', '🤩'];

export const MultiplayerHubModal: React.FC<MultiplayerHubModalProps> = ({
  open,
  initialTab = 'friends',
  onClose,
  idToken,
  currentUid,
  currentDisplayName,
  socialProfile = null,
  onOpenUsernameModal,
  isOwnerAdmin,
  onRequireSignIn,
  onUsePromptInChat,
  currentConversation,
  pendingJoinServerCode,
  onConsumedJoinServerCode,
  pendingOpenServerId = null,
  pendingAutoAnswerCallMode = null,
  onConsumedOpenServer,
  chatWallpaperStyle,
  onOpenPlusBenefits,
  onOpenThemeCustomizer,
}) => {
  const [tab, setTab] = useState<MultiplayerTab>(initialTab);
  const [onlinePlatformCount, setOnlinePlatformCount] = useState(1);
  const [statusBanner, setStatusBanner] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  // WebSocket live connection
  const wsRef = useRef<WebSocket | null>(null);
  const activeServerIdRef = useRef<string | null>(null);

  // 1. Invite-only Chat Servers & 1-on-1 Direct Chats state
  const [servers, setServers] = useState<ChatServerSummary[]>([]);
  const [serversLoading, setServersLoading] = useState(false);
  const [activeServerId, setActiveServerId] = useState<string | null>(null);
  const [mobileChatPaneOpen, setMobileChatPaneOpen] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [serverMessages, setServerMessages] = useState<ChatServerMessageItem[]>([]);
  const [serverMembers, setServerMembers] = useState<
    Array<{ uid: string; displayName: string; role: string; joinedAt: number }>
  >([]);
  const [serverReadReceipts, setServerReadReceipts] = useState<Record<string, number>>({});
  const [serverOnlineMembers, setServerOnlineMembers] = useState<Array<{ uid: string; displayName: string }>>([]);
  const [serverMsgInput, setServerMsgInput] = useState('');
  const [sendingServerMsg, setSendingServerMsg] = useState(false);
  const [showCreateServer, setShowCreateServer] = useState(false);
  const [newServerName, setNewServerName] = useState('');
  const [newServerDesc, setNewServerDesc] = useState('');
  const [newServerEmoji, setNewServerEmoji] = useState('🚀');
  const [joinCodeInput, setJoinCodeInput] = useState('');
  const [copiedInviteId, setCopiedInviteId] = useState<string | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  // Communications Suite: message search, group info/admin, calls history, privacy & blocks, WS status
  const [wsStatus, setWsStatus] = useState<'connecting' | 'connected' | 'reconnecting'>('connecting');
  const [chatSearchOpen, setChatSearchOpen] = useState(false);
  const [chatSearchQuery, setChatSearchQuery] = useState('');
  const [groupInfoOpen, setGroupInfoOpen] = useState(false);
  const [editGroupName, setEditGroupName] = useState('');
  const [editGroupDesc, setEditGroupDesc] = useState('');
  const [editGroupEmoji, setEditGroupEmoji] = useState('🚀');
  const [editGroupAvatarUrl, setEditGroupAvatarUrl] = useState('');
  const [uploadingGroupAvatar, setUploadingGroupAvatar] = useState(false);
  const groupAvatarInputRef = useRef<HTMLInputElement | null>(null);
  const [savingGroupInfo, setSavingGroupInfo] = useState(false);
  const [failedMessages, setFailedMessages] = useState<
    Array<{
      tempId: string;
      serverId: string;
      text: string;
      replySnapshot: { id: string; senderName: string; preview: string } | null;
      error: string;
    }>
  >([]);
  const [callHistory, setCallHistory] = useState<CommsCallHistoryItem[]>([]);
  const [callHistoryLoading, setCallHistoryLoading] = useState(false);
  const [commsPrefs, setCommsPrefs] = useState<CommsPreferences>({
    whoCanMessage: 'everyone',
    showOnlineStatus: true,
    showLastActive: true,
    notifyDms: true,
    notifyGroups: true,
    notifyCalls: true,
    notifyAiReplies: true,
  });
  const [commsPrefsLoading, setCommsPrefsLoading] = useState(false);
  const [blockedUids, setBlockedUids] = useState<string[]>([]);
  const [turnConfigured, setTurnConfigured] = useState(false);
  const [turnRequiredMessage, setTurnRequiredMessage] = useState(
    'Direct peer-to-peer call could not connect through your network firewall/NAT using free STUN servers. A TURN relay would be required — no paid service was activated. Text messaging and AI chat continue working normally.'
  );
  const [callConnectionState, setCallConnectionState] = useState<
    'idle' | 'connecting' | 'connected' | 'reconnecting' | 'failed'
  >('idle');
  const [callDurationSec, setCallDurationSec] = useState(0);
  const [callQuality, setCallQuality] = useState<'measuring' | 'good' | 'fair' | 'poor'>('measuring');
  const [callRttMs, setCallRttMs] = useState<number | null>(null);
  const [callFailureMessage, setCallFailureMessage] = useState<string | null>(null);
  const iceServersRef = useRef<RTCIceServer[]>([
    {
      urls: [
        'stun:stun.l.google.com:19302',
        'stun:stun1.l.google.com:19302',
        'stun:stun2.l.google.com:19302',
        'stun:stun3.l.google.com:19302',
      ],
    },
  ]);

  // WhatsApp/Instagram Social Messaging Toolkit state
  const [chatCameraOpen, setChatCameraOpen] = useState(false);
  const [stickerStudioOpen, setStickerStudioOpen] = useState(false);
  const [replyToMsg, setReplyToMsg] = useState<{ id: string; senderName: string; preview: string } | null>(null);
  const [translatedMap, setTranslatedMap] = useState<Record<string, { lang: string; text: string }>>({});
  const [translatingId, setTranslatingId] = useState<string | null>(null);
  const [translateTargetLang, setTranslateTargetLang] = useState('English');
  const [copiedMsgId, setCopiedMsgId] = useState<string | null>(null);
  const [cachedFriends, setCachedFriends] = useState<SocialPersonEntry[]>([]);
  const [pendingAutoCallMode, setPendingAutoCallMode] = useState<'voice' | 'video' | null>(null);

  // WhatsApp-style Chat Filters, Pinned Chats, Scheduled Mute/Hide & 6 Customizable Default Reactions
  const [chatFilterTab, setChatFilterTab] = useState<'all' | 'unread' | 'favourites' | 'groups'>('all');
  const [pinnedChatIds, setPinnedChatIds] = useState<string[]>(() => {
    try {
      const parsed = JSON.parse(localStorage.getItem('apexnova_pinned_social_chats_v1') || '[]');
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  });
  const [hiddenChatSchedule, setHiddenChatSchedule] = useState<Record<string, number>>(() => {
    try {
      const parsed = JSON.parse(localStorage.getItem('apexnova_hidden_social_chats_v1') || '{}');
      return parsed && typeof parsed === 'object' ? parsed : {};
    } catch {
      return {};
    }
  });
  const [showHiddenChats, setShowHiddenChats] = useState(false);
  const [customReactions, setCustomReactions] = useState<string[]>(() => {
    try {
      const parsed = JSON.parse(localStorage.getItem('apexnova_custom_reactions_v1') || '[]');
      return Array.isArray(parsed) && parsed.length === 6 ? parsed : [...QUICK_REACTIONS];
    } catch {
      return [...QUICK_REACTIONS];
    }
  });
  const [editingReactions, setEditingReactions] = useState(false);

  const togglePinChat = useCallback((serverId: string) => {
    setPinnedChatIds((prev) => {
      const exists = prev.includes(serverId);
      const next = exists ? prev.filter((id) => id !== serverId) : [serverId, ...prev].slice(0, 10);
      try {
        localStorage.setItem('apexnova_pinned_social_chats_v1', JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  const scheduleHideChat = useCallback((serverId: string, durationMinutes: number | null) => {
    setHiddenChatSchedule((prev) => {
      const next = { ...prev };
      if (durationMinutes === null) {
        delete next[serverId];
      } else {
        next[serverId] = durationMinutes === 0 ? 0 : Date.now() + durationMinutes * 60_000;
      }
      try {
        localStorage.setItem('apexnova_hidden_social_chats_v1', JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  const updateCustomReactionSlot = useCallback((index: number, emoji: string) => {
    setCustomReactions((prev) => {
      const next = [...prev];
      next[index] = emoji;
      try {
        localStorage.setItem('apexnova_custom_reactions_v1', JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  // Media attachment & notifications in Multiplayer Chat Servers
  const serverMediaInputRef = useRef<HTMLInputElement | null>(null);
  const [uploadingServerMedia, setUploadingServerMedia] = useState(false);
  const [notifPermission, setNotifPermission] = useState<string>(() =>
    typeof Notification !== 'undefined' ? Notification.permission : 'unsupported'
  );
  const [pushSubscribed, setPushSubscribed] = useState(false);
  const [pushBusy, setPushBusy] = useState(false);
  const [copiedLaunchPitch, setCopiedLaunchPitch] = useState(false);
  const recentNotifDedupRef = useRef<Map<string, number>>(new Map());
  const commsPrefsRef = useRef<CommsPreferences>(commsPrefs);
  const serversRef = useRef<ChatServerSummary[]>(servers);

  // Live WebRTC Voice & Video Call state for Multiplayer Chat Servers
  const [inCall, setInCall] = useState(false);
  const [callVideoOn, setCallVideoOn] = useState(true);
  const [callAudioOn, setCallAudioOn] = useState(true);
  const [callParticipants, setCallParticipants] = useState<
    Array<{ uid: string; displayName: string; videoEnabled: boolean; audioEnabled: boolean }>
  >([]);
  const [incomingCall, setIncomingCall] = useState<{
    serverId: string;
    serverName?: string;
    callerName: string;
    videoEnabled: boolean;
  } | null>(null);
  const [remoteStreams, setRemoteStreams] = useState<
    Array<{ uid: string; displayName: string; stream: MediaStream }>
  >([]);
  const localStreamRef = useRef<MediaStream | null>(null);
  const localVideoRef = useRef<HTMLVideoElement | null>(null);
  const peerConnectionsRef = useRef<Map<string, RTCPeerConnection>>(new Map());
  const inCallRef = useRef(false);

  // 2. Owner Announcements state
  const [announcementsList, setAnnouncementsList] = useState<AnnouncementItem[]>([]);
  const [annLoading, setAnnLoading] = useState(false);
  const [annTitle, setAnnTitle] = useState('');
  const [annBody, setAnnBody] = useState('');
  const [annTag, setAnnTag] = useState<'Update' | 'Release' | 'Event' | 'Maintenance'>('Update');
  const [annPinned, setAnnPinned] = useState(true);
  const [annBusy, setAnnBusy] = useState(false);

  // 3. Shared Chats & Prompts Showcase state
  const [showcaseItems, setShowcaseItems] = useState<SharedShowcaseItem[]>([]);
  const [showcaseLoading, setShowcaseLoading] = useState(false);
  const [showcaseFilterKind, setShowcaseFilterKind] = useState<'all' | 'prompt' | 'chat'>('all');
  const [showcaseCategory, setShowcaseCategory] = useState('All');
  const [showcaseSearch, setShowcaseSearch] = useState('');
  const [showPublishBox, setShowPublishBox] = useState(false);
  const [pubKind, setPubKind] = useState<'prompt' | 'chat'>('prompt');
  const [pubTitle, setPubTitle] = useState('');
  const [pubDesc, setPubDesc] = useState('');
  const [pubCategory, setPubCategory] = useState('General');
  const [pubPromptText, setPubPromptText] = useState('');
  const [pubBusy, setPubBusy] = useState(false);
  const [expandedChatId, setExpandedChatId] = useState<string | null>(null);

  // 4. Verified Free Reward state
  const [rewardStatus, setRewardStatus] = useState<RewardStatusPayload | null>(null);
  const [rewardLoading, setRewardLoading] = useState(false);
  const [feedbackRating, setFeedbackRating] = useState(5);
  const [feedbackComment, setFeedbackComment] = useState('');
  const [feedbackBusy, setFeedbackBusy] = useState(false);
  const [claimBusy, setClaimBusy] = useState(false);
  const [manualRefInput, setManualRefInput] = useState('');
  const [copiedRefLink, setCopiedRefLink] = useState(false);

  useEffect(() => {
    if (open) {
      setTab(initialTab);
      setStatusBanner(null);
    }
  }, [open, initialTab]);

  useEffect(() => {
    activeServerIdRef.current = activeServerId;
  }, [activeServerId]);

  useEffect(() => {
    inCallRef.current = inCall;
  }, [inCall]);

  useEffect(() => {
    commsPrefsRef.current = commsPrefs;
  }, [commsPrefs]);

  useEffect(() => {
    serversRef.current = servers;
  }, [servers]);

  const sendBrowserNotification = useCallback(
    (
      title: string,
      body: string,
      opts?: { kind?: 'dm' | 'group' | 'call' | 'announcement'; serverId?: string; dedupKey?: string }
    ) => {
      const prefs = commsPrefsRef.current;
      if (opts?.serverId) {
        const srv = serversRef.current.find((s) => s.id === opts.serverId);
        if (srv?.muted) return;
      }
      if (opts?.kind === 'dm' && !prefs.notifyDms) return;
      if (opts?.kind === 'group' && !prefs.notifyGroups) return;
      if (opts?.kind === 'call' && !prefs.notifyCalls) return;

      const dedupKey = opts?.dedupKey || `${opts?.kind || 'gen'}:${opts?.serverId || ''}:${title}:${body.slice(0, 40)}`;
      const now = Date.now();
      const prev = recentNotifDedupRef.current.get(dedupKey);
      if (prev && now - prev < 5000) return;
      recentNotifDedupRef.current.set(dedupKey, now);
      if (recentNotifDedupRef.current.size > 100) {
        for (const [k, ts] of recentNotifDedupRef.current.entries()) {
          if (now - ts > 15_000) recentNotifDedupRef.current.delete(k);
        }
      }

      playUiSound('notify');
      if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
        try {
          new Notification(title, {
            body: body.slice(0, 140),
            icon: '/pwa-192x192.png',
            tag: dedupKey.slice(0, 64),
          });
        } catch {
          // non-fatal
        }
      }
    },
    []
  );

  // Fetch server-configured ICE/TURN servers for WebRTC calls (zero-cost STUN by default)
  useEffect(() => {
    if (!open || !idToken) return;
    let cancelled = false;
    void fetchCommsIceConfig(idToken).then((cfg) => {
      if (cancelled) return;
      if (Array.isArray(cfg.iceServers) && cfg.iceServers.length > 0) {
        iceServersRef.current = cfg.iceServers;
      }
      setTurnConfigured(Boolean(cfg.turnConfigured));
      if (cfg.turnRequiredMessage) {
        setTurnRequiredMessage(cfg.turnRequiredMessage);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [open, idToken]);

  const turnRequiredMsgRef = useRef(turnRequiredMessage);
  useEffect(() => {
    turnRequiredMsgRef.current = turnRequiredMessage;
  }, [turnRequiredMessage]);

  const createPeerConnection = useCallback((peerUid: string, peerName: string, serverId: string) => {
    const existing = peerConnectionsRef.current.get(peerUid);
    if (existing) existing.close();

    const pc = new RTCPeerConnection({
      iceServers: iceServersRef.current,
    });

    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((track) => {
        pc.addTrack(track, localStreamRef.current!);
      });
    }

    pc.onicecandidate = (evt) => {
      if (evt.candidate && wsRef.current?.readyState === WebSocket.OPEN) {
        wsRef.current.send(
          JSON.stringify({
            type: 'call:ice',
            serverId,
            targetUid: peerUid,
            candidate: evt.candidate,
          })
        );
      }
    };

    pc.onconnectionstatechange = () => {
      const state = pc.connectionState;
      if (state === 'connected') {
        setCallConnectionState('connected');
        setCallFailureMessage(null);
      } else if (state === 'connecting' || state === 'new') {
        setCallConnectionState('connecting');
      } else if (state === 'disconnected') {
        setCallConnectionState('reconnecting');
        try {
          if (typeof pc.restartIce === 'function') pc.restartIce();
        } catch {
          // non-fatal
        }
      } else if (state === 'failed') {
        setCallConnectionState('failed');
        setCallFailureMessage(turnRequiredMsgRef.current);
      }
    };

    pc.oniceconnectionstatechange = () => {
      const st = pc.iceConnectionState;
      if (st === 'connected' || st === 'completed') {
        setCallConnectionState('connected');
        setCallFailureMessage(null);
      } else if (st === 'disconnected') {
        setCallConnectionState('reconnecting');
        try {
          if (typeof pc.restartIce === 'function') pc.restartIce();
        } catch {
          // non-fatal
        }
      } else if (st === 'failed') {
        setCallConnectionState('failed');
        setCallFailureMessage(turnRequiredMsgRef.current);
      }
    };

    pc.ontrack = (evt) => {
      const [stream] = evt.streams;
      if (!stream) return;
      setRemoteStreams((prev) => {
        const filtered = prev.filter((p) => p.uid !== peerUid);
        return [...filtered, { uid: peerUid, displayName: peerName, stream }];
      });
    };

    peerConnectionsRef.current.set(peerUid, pc);
    return pc;
  }, []);

  // Call duration timer & live WebRTC RTT quality polling
  useEffect(() => {
    if (!inCall) {
      setCallDurationSec(0);
      setCallQuality('measuring');
      setCallRttMs(null);
      return;
    }
    const tick = window.setInterval(() => {
      setCallDurationSec((s) => s + 1);
    }, 1000);
    const qualityPoll = window.setInterval(() => {
      const pcs = Array.from(peerConnectionsRef.current.values());
      if (pcs.length === 0) return;
      void pcs[0]
        .getStats()
        .then((stats) => {
          let rttSec: number | null = null;
          stats.forEach((report) => {
            if (
              report.type === 'candidate-pair' &&
              (report as { state?: string; nominated?: boolean }).state === 'succeeded' &&
              typeof (report as { currentRoundTripTime?: number }).currentRoundTripTime === 'number'
            ) {
              rttSec = (report as { currentRoundTripTime: number }).currentRoundTripTime;
            }
          });
          if (rttSec !== null) {
            const ms = Math.round(rttSec * 1000);
            setCallRttMs(ms);
            setCallQuality(ms < 150 ? 'good' : ms < 350 ? 'fair' : 'poor');
          }
        })
        .catch(() => {});
    }, 3000);
    return () => {
      window.clearInterval(tick);
      window.clearInterval(qualityPoll);
    };
  }, [inCall]);

  // Surface honest zero-cost STUN / TURN-required diagnostic if P2P negotiation stalls > 15s
  useEffect(() => {
    if (!inCall || callConnectionState !== 'connecting') return;
    const timer = window.setTimeout(() => {
      if (peerConnectionsRef.current.size > 0) {
        setCallFailureMessage(turnRequiredMsgRef.current);
      }
    }, 15_000);
    return () => window.clearTimeout(timer);
  }, [inCall, callConnectionState]);

  const declineIncomingCall = useCallback(() => {
    if (incomingCall && wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(
        JSON.stringify({ type: 'call:decline', serverId: incomingCall.serverId })
      );
    }
    setIncomingCall(null);
    playUiSound('close');
  }, [incomingCall]);

  const leaveCall = useCallback(() => {
    const srvId = activeServerIdRef.current;
    if (srvId && wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type: 'call:leave', serverId: srvId }));
    }
    peerConnectionsRef.current.forEach((pc) => pc.close());
    peerConnectionsRef.current.clear();
    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((t) => t.stop());
      localStreamRef.current = null;
    }
    setRemoteStreams([]);
    setInCall(false);
    setCallConnectionState('idle');
    setCallDurationSec(0);
    setCallQuality('measuring');
    setCallRttMs(null);
    setCallFailureMessage(null);
    setIncomingCall(null);
    playUiSound('close');
  }, []);

  const joinCall = useCallback(
    async (withVideo: boolean) => {
      const srvId = activeServerIdRef.current;
      if (!srvId || !idToken) return;
      if (!navigator.mediaDevices?.getUserMedia) {
        setStatusBanner({
          kind: 'err',
          text: 'Your browser does not support WebRTC microphone/camera calls on this connection.',
        });
        return;
      }
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: true,
          video: withVideo ? { width: { ideal: 640 }, height: { ideal: 360 } } : false,
        });
        localStreamRef.current = stream;
        setCallVideoOn(withVideo);
        setCallAudioOn(true);
        setInCall(true);
        setCallConnectionState('connecting');
        setCallFailureMessage(null);
        setIncomingCall(null);
        playUiSound('success');
        window.setTimeout(() => {
          if (localVideoRef.current) {
            localVideoRef.current.srcObject = stream;
          }
        }, 50);
        if (wsRef.current?.readyState === WebSocket.OPEN) {
          wsRef.current.send(
            JSON.stringify({
              type: 'call:join',
              serverId: srvId,
              videoEnabled: withVideo,
              audioEnabled: true,
            })
          );
        }
      } catch (err) {
        const name = err instanceof DOMException ? err.name : '';
        const text =
          name === 'NotAllowedError' || name === 'PermissionDeniedError'
            ? 'Microphone/camera permission was denied. Enable permissions in your browser site settings and try again.'
            : name === 'NotFoundError'
            ? 'No microphone or camera device was detected on this device.'
            : 'Could not access microphone/camera. Please allow device permissions to start a call.';
        setStatusBanner({ kind: 'err', text });
      }
    },
    [idToken]
  );

  const acceptIncomingCall = useCallback(() => {
    if (!incomingCall) return;
    const targetServerId = incomingCall.serverId;
    const withVideo = incomingCall.videoEnabled;
    setIncomingCall(null);
    if (tab !== 'servers' || activeServerIdRef.current !== targetServerId) {
      setTab('servers');
      setActiveServerId(targetServerId);
      setMobileChatPaneOpen(true);
      setPendingAutoCallMode(withVideo ? 'video' : 'voice');
    } else {
      void joinCall(withVideo);
    }
  }, [incomingCall, tab, joinCall]);

  const toggleCallAudio = () => {
    const next = !callAudioOn;
    setCallAudioOn(next);
    localStreamRef.current?.getAudioTracks().forEach((t) => {
      t.enabled = next;
    });
    if (activeServerIdRef.current && wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(
        JSON.stringify({
          type: 'call:media-state',
          serverId: activeServerIdRef.current,
          audioEnabled: next,
          videoEnabled: callVideoOn,
        })
      );
    }
  };

  const toggleCallVideo = () => {
    const next = !callVideoOn;
    setCallVideoOn(next);
    localStreamRef.current?.getVideoTracks().forEach((t) => {
      t.enabled = next;
    });
    if (activeServerIdRef.current && wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(
        JSON.stringify({
          type: 'call:media-state',
          serverId: activeServerIdRef.current,
          audioEnabled: callAudioOn,
          videoEnabled: next,
        })
      );
    }
  };

  const showToast = useCallback((kind: 'ok' | 'err', text: string) => {
    setStatusBanner({ kind, text });
  }, []);

  // Load Announcements
  const loadAnnouncements = useCallback(async () => {
    setAnnLoading(true);
    try {
      const data = await fetchAnnouncements();
      setAnnouncementsList(data.announcements);
      setOnlinePlatformCount(data.onlineUsersCount);
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Unable to load announcements.');
    } finally {
      setAnnLoading(false);
    }
  }, [showToast]);

  // Load Shared Showcase
  const loadShowcase = useCallback(async () => {
    setShowcaseLoading(true);
    try {
      const items = await fetchSharedShowcase({
        kind: showcaseFilterKind,
        category: showcaseCategory,
        search: showcaseSearch,
      });
      setShowcaseItems(items);
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Unable to load shared showcase.');
    } finally {
      setShowcaseLoading(false);
    }
  }, [showcaseFilterKind, showcaseCategory, showcaseSearch, showToast]);

  // Load Chat Servers
  const loadServers = useCallback(async () => {
    if (!idToken) return;
    setServersLoading(true);
    try {
      const list = await fetchChatServers(idToken, currentDisplayName);
      setServers(list);
      if (list.length > 0 && !activeServerIdRef.current) {
        setActiveServerId(list[0].id);
      }
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Unable to load servers.');
    } finally {
      setServersLoading(false);
    }
  }, [idToken, currentDisplayName, showToast]);

  // Load Server Messages, Members & Read Receipts
  const loadMessagesForServer = useCallback(
    async (serverId: string) => {
      if (!idToken) return;
      try {
        const res = await fetchServerMessagesApi(idToken, serverId);
        setServerMessages(res.messages);
        setServerOnlineMembers(res.onlineMembers);
        setServerMembers(res.members);
        setServerReadReceipts(res.readReceipts);
        setServers((prev) =>
          prev.map((s) => (s.id === serverId ? { ...s, unreadCount: 0 } : s))
        );
        void markServerReadApi({ idToken, serverId }).then((updated) => {
          if (updated && Object.keys(updated).length > 0) {
            setServerReadReceipts(updated);
          }
        });
      } catch (err) {
        showToast('err', err instanceof Error ? err.message : 'Unable to load room chat.');
      }
    },
    [idToken, showToast]
  );

  // Load Call History
  const loadCallHistory = useCallback(async () => {
    if (!idToken) return;
    setCallHistoryLoading(true);
    try {
      const list = await fetchCommsCallHistory(idToken);
      setCallHistory(list);
    } finally {
      setCallHistoryLoading(false);
    }
  }, [idToken]);

  // Load Privacy & Notification Preferences + Blocked Users
  const loadCommsPrivacy = useCallback(async () => {
    if (!idToken) return;
    setCommsPrefsLoading(true);
    try {
      const [prefs, blocks] = await Promise.all([
        fetchCommsPreferences(idToken),
        fetchBlockedUsersApi(idToken),
      ]);
      setCommsPrefs(prefs);
      setBlockedUids(blocks);
    } finally {
      setCommsPrefsLoading(false);
    }
  }, [idToken]);

  // Load Reward Status
  const loadRewardStatus = useCallback(async () => {
    if (!idToken) return;
    setRewardLoading(true);
    try {
      const st = await fetchRewardStatusApi(idToken, currentDisplayName);
      setRewardStatus(st);
      if (st.feedbackRating) setFeedbackRating(st.feedbackRating);
      if (st.feedbackComment) setFeedbackComment(st.feedbackComment);
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Unable to load reward progress.');
    } finally {
      setRewardLoading(false);
    }
  }, [idToken, currentDisplayName, showToast]);

  // Trigger tab data fetches
  useEffect(() => {
    if (!open) return;
    if (tab === 'announcements') void loadAnnouncements();
    else if (tab === 'showcase') void loadShowcase();
    else if (tab === 'servers' && idToken) void loadServers();
    else if (tab === 'calls' && idToken) void loadCallHistory();
    else if (tab === 'privacy' && idToken) void loadCommsPrivacy();
    else if (tab === 'rewards' && idToken) void loadRewardStatus();
  }, [
    open,
    tab,
    idToken,
    loadAnnouncements,
    loadShowcase,
    loadServers,
    loadCallHistory,
    loadCommsPrivacy,
    loadRewardStatus,
  ]);

  // Auto-join pending server invite link
  useEffect(() => {
    if (!open || !idToken || !pendingJoinServerCode) return;
    const join = async () => {
      try {
        const srv = await joinChatServerApi({
          idToken,
          displayName: currentDisplayName,
          inviteCode: pendingJoinServerCode,
        });
        showToast('ok', `Joined server "${srv.name}"!`);
        setTab('servers');
        await loadServers();
        setActiveServerId(srv.id);
        setMobileChatPaneOpen(true);
      } catch (err) {
        showToast('err', err instanceof Error ? err.message : 'Could not join invited server.');
      } finally {
        onConsumedJoinServerCode?.();
      }
    };
    void join();
  }, [open, idToken, pendingJoinServerCode, currentDisplayName, loadServers, onConsumedJoinServerCode, showToast]);

  // Jump directly into a server or answer an incoming phone/global call
  useEffect(() => {
    if (!open || !idToken || !pendingOpenServerId) return;
    setTab('servers');
    setActiveServerId(pendingOpenServerId);
    setMobileChatPaneOpen(true);
    void loadServers();
    if (pendingAutoAnswerCallMode) {
      setIncomingCall(null);
      setPendingAutoCallMode(pendingAutoAnswerCallMode === 'video' ? 'video' : 'voice');
    }
    onConsumedOpenServer?.();
  }, [open, idToken, pendingOpenServerId, pendingAutoAnswerCallMode, loadServers, onConsumedOpenServer]);

  // Connect live /ws/multiplayer WebSocket while modal is open (with automatic reconnect)
  useEffect(() => {
    if (!open) return;
    let closedByCleanup = false;
    let reconnectTimer: number | null = null;
    let activeWs: WebSocket | null = null;

    const connect = () => {
      if (closedByCleanup) return;
      setWsStatus((prev) => (prev === 'connected' ? 'reconnecting' : 'connecting'));
      const ws = new WebSocket(resolveWsUrl('/ws/multiplayer'));
      activeWs = ws;
      wsRef.current = ws;

      ws.onopen = () => {
        setWsStatus('connected');
        if (idToken) {
          ws.send(JSON.stringify({ type: 'auth', idToken, displayName: currentDisplayName }));
        }
      };

      ws.onclose = () => {
        if (closedByCleanup) return;
        setWsStatus('reconnecting');
        reconnectTimer = window.setTimeout(connect, 2500);
      };

      ws.onerror = () => {
        // handled by onclose reconnect
      };

      ws.onmessage = (ev) => {
        let data: Record<string, unknown>;
        try {
          data = JSON.parse(String(ev.data));
        } catch {
          return;
        }

        if (data.type === 'auth:ok') {
          if (typeof data.onlineUsersCount === 'number') {
            setOnlinePlatformCount(data.onlineUsersCount);
          }
          if (activeServerIdRef.current) {
            ws.send(JSON.stringify({ type: 'server:subscribe', serverId: activeServerIdRef.current }));
          }
        } else if (data.type === 'platform:presence' && typeof data.onlineUsersCount === 'number') {
          setOnlinePlatformCount(data.onlineUsersCount);
        } else if (data.type === 'announcement:new' && data.announcement) {
          const ann = data.announcement as AnnouncementItem;
          setAnnouncementsList((prev) => [ann, ...prev.filter((a) => a.id !== ann.id)]);
          sendBrowserNotification(`APEXNOVA Announcement: ${ann.title}`, ann.body, {
            kind: 'announcement',
            dedupKey: `ann:${ann.id}`,
          });
        } else if (data.type === 'announcement:deleted' && typeof data.id === 'string') {
          setAnnouncementsList((prev) => prev.filter((a) => a.id !== data.id));
        } else if (data.type === 'server:message' && data.message) {
          const srvId = String(data.serverId || '');
          const msg = data.message as ChatServerMessageItem;
          const preview = (msg.content || msg.mediaName || 'Shared media').slice(0, 80);
          setServers((prev) =>
            prev.map((s) =>
              s.id === srvId
                ? {
                    ...s,
                    lastMessagePreview: preview,
                    lastMessageAt: msg.createdAt,
                    unreadCount:
                      srvId === activeServerIdRef.current || msg.senderUid === currentUid
                        ? 0
                        : (s.unreadCount || 0) + 1,
                  }
                : s
            )
          );
          if (srvId === activeServerIdRef.current) {
            setServerMessages((prev) => (prev.some((m) => m.id === msg.id) ? prev : [...prev, msg]));
            if (msg.senderUid !== currentUid) {
              const targetSrv = serversRef.current.find((s) => s.id === srvId);
              sendBrowserNotification(
                `${msg.senderName}${msg.senderUsername ? ` (@${msg.senderUsername})` : ''}`,
                msg.content || 'Sent a photo or sticker',
                {
                  kind: targetSrv?.isDirectMessage ? 'dm' : 'group',
                  serverId: srvId,
                  dedupKey: `msg:${msg.id}`,
                }
              );
              if (idToken) {
                void markServerReadApi({ idToken, serverId: srvId }).then((updated) => {
                  if (updated && Object.keys(updated).length > 0) {
                    setServerReadReceipts(updated);
                  }
                });
              }
            }
          }
        } else if (data.type === 'social:message-notify') {
          const srvId = String(data.serverId || '');
          const fromName = String(data.fromName || 'Member');
          const preview = String(data.preview || 'New message');
          const isDm = Boolean(data.isDirectMessage);
          if (srvId && srvId !== activeServerIdRef.current) {
            setServers((prev) =>
              prev.map((s) =>
                s.id === srvId
                  ? {
                      ...s,
                      unreadCount: (s.unreadCount || 0) + 1,
                      lastMessagePreview: preview.slice(0, 80),
                      lastMessageAt: new Date().toISOString(),
                    }
                  : s
              )
            );
            sendBrowserNotification(
              isDm ? fromName : `${fromName} in ${String(data.serverName || 'Group')}`,
              preview,
              {
                kind: isDm ? 'dm' : 'group',
                serverId: srvId,
                dedupKey: `notify:${srvId}:${preview.slice(0, 30)}`,
              }
            );
          }
        } else if (data.type === 'server:message-deleted') {
          const srvId = String(data.serverId || '');
          const messageId = String(data.messageId || '');
          if (srvId === activeServerIdRef.current && messageId) {
            setServerMessages((prev) => prev.filter((m) => m.id !== messageId));
          }
        } else if (data.type === 'server:read') {
          const srvId = String(data.serverId || '');
          const readerUid = String(data.readerUid || data.uid || '');
          const readAt = typeof data.readAt === 'number' ? data.readAt : Date.now();
          if (srvId === activeServerIdRef.current) {
            if (data.readReceipts && typeof data.readReceipts === 'object') {
              setServerReadReceipts((prev) => ({
                ...prev,
                ...(data.readReceipts as Record<string, number>),
              }));
            } else if (readerUid) {
              setServerReadReceipts((prev) => ({ ...prev, [readerUid]: readAt }));
            }
          }
        } else if (data.type === 'server:members-updated') {
          const srvId = String(data.serverId || '');
          void loadServers();
          if (srvId === activeServerIdRef.current) {
            void loadMessagesForServer(srvId);
          }
        } else if (data.type === 'server:reaction') {
          const srvId = String(data.serverId || '');
          const messageId = String(data.messageId || '');
          if (srvId === activeServerIdRef.current && messageId && data.reactions) {
            setServerMessages((prev) =>
              prev.map((m) =>
                m.id === messageId
                  ? { ...m, reactionsJson: data.reactions as Record<string, string[]> }
                  : m
              )
            );
          }
        } else if (data.type === 'social:friend_update') {
          const fromName = String(data.fromName || 'Someone');
          sendBrowserNotification('APEXNOVA Friends', `${fromName} updated your friend status!`, {
            kind: 'dm',
            dedupKey: `friend:${fromName}`,
          });
        } else if (data.type === 'social:dm_opened') {
          const fromName = String(data.fromName || 'A friend');
          void loadServers();
          sendBrowserNotification('New Direct Chat', `${fromName} opened a 1-on-1 chat with you!`, {
            kind: 'dm',
            dedupKey: `dmopen:${fromName}`,
          });
        } else if (data.type === 'server:presence') {
          const srvId = String(data.serverId || '');
          if (srvId === activeServerIdRef.current && Array.isArray(data.onlineMembers)) {
            setServerOnlineMembers(
              data.onlineMembers as Array<{ uid: string; displayName: string }>
            );
          }
        } else if (data.type === 'call:participants') {
          const srvId = String(data.serverId || '');
          if (srvId === activeServerIdRef.current && Array.isArray(data.participants)) {
            setCallParticipants(
              data.participants as Array<{
                uid: string;
                displayName: string;
                videoEnabled: boolean;
                audioEnabled: boolean;
              }>
            );
          }
        } else if (data.type === 'call:ring') {
          const srvId = String(data.serverId || '');
          const callerName = String(data.callerName || 'Member');
          const srvName = String(data.serverName || 'APEXNOVA Chat');
          if (!srvId) return;
          if (inCallRef.current) {
            // Auto-signal busy when user is already in another live call
            if (ws.readyState === WebSocket.OPEN) {
              ws.send(JSON.stringify({ type: 'call:busy', serverId: srvId }));
            }
          } else {
            playUiSound('ring');
            setIncomingCall({
              serverId: srvId,
              serverName: srvName,
              callerName,
              videoEnabled: Boolean(data.videoEnabled),
            });
            sendBrowserNotification(
              `Incoming ${data.videoEnabled ? 'Video' : 'Voice'} Call`,
              `${callerName} is calling in ${srvName}`,
              {
                kind: 'call',
                serverId: srvId,
                dedupKey: `call:${srvId}`,
              }
            );
          }
        } else if (
          data.type === 'call:decline' ||
          data.type === 'call:declined' ||
          data.type === 'call:busy'
        ) {
          const byName = String(data.fromName || data.byName || 'Participant');
          setStatusBanner({
            kind: 'err',
            text:
              data.type === 'call:busy'
                ? `${byName} is currently busy on another call.`
                : `${byName} declined the call.`,
          });
        } else if (data.type === 'call:error' || data.type === 'error') {
          const errText = String(data.error || 'Real-time signaling notice.');
          setStatusBanner({ kind: 'err', text: errText });
        } else if (data.type === 'call:peer-joined' && inCallRef.current) {
          const srvId = String(data.serverId || '');
          const peerUid = String(data.peerUid || '');
          const peerName = String(data.peerName || 'Member');
          if (srvId === activeServerIdRef.current && peerUid) {
            const pc = createPeerConnection(peerUid, peerName, srvId);
            void pc.createOffer().then(async (offer) => {
              await pc.setLocalDescription(offer);
              ws.send(JSON.stringify({ type: 'call:offer', serverId: srvId, targetUid: peerUid, sdp: offer }));
            });
          }
        } else if (data.type === 'call:offer' && inCallRef.current) {
          const srvId = String(data.serverId || '');
          const fromUid = String(data.fromUid || '');
          const fromName = String(data.fromName || 'Member');
          if (srvId === activeServerIdRef.current && fromUid && data.sdp) {
            const pc = createPeerConnection(fromUid, fromName, srvId);
            void pc
              .setRemoteDescription(new RTCSessionDescription(data.sdp as RTCSessionDescriptionInit))
              .then(() => pc.createAnswer())
              .then(async (answer) => {
                await pc.setLocalDescription(answer);
                ws.send(JSON.stringify({ type: 'call:answer', serverId: srvId, targetUid: fromUid, sdp: answer }));
              });
          }
        } else if (data.type === 'call:answer' && inCallRef.current) {
          const fromUid = String(data.fromUid || '');
          const pc = peerConnectionsRef.current.get(fromUid);
          if (pc && data.sdp) {
            void pc.setRemoteDescription(new RTCSessionDescription(data.sdp as RTCSessionDescriptionInit));
          }
        } else if (data.type === 'call:ice' && inCallRef.current) {
          const fromUid = String(data.fromUid || '');
          const pc = peerConnectionsRef.current.get(fromUid);
          if (pc && data.candidate) {
            void pc.addIceCandidate(new RTCIceCandidate(data.candidate as RTCIceCandidateInit)).catch(() => {});
          }
        } else if (data.type === 'call:peer-left') {
          const peerUid = String(data.peerUid || '');
          const pc = peerConnectionsRef.current.get(peerUid);
          pc?.close();
          peerConnectionsRef.current.delete(peerUid);
          setRemoteStreams((prev) => prev.filter((r) => r.uid !== peerUid));
        }
      };
    };

    connect();

    return () => {
      closedByCleanup = true;
      if (reconnectTimer !== null) window.clearTimeout(reconnectTimer);
      leaveCall();
      try {
        activeWs?.close();
      } catch {
        // ignore
      }
      wsRef.current = null;
    };
  }, [
    open,
    idToken,
    currentDisplayName,
    currentUid,
    createPeerConnection,
    leaveCall,
    loadServers,
    loadMessagesForServer,
    sendBrowserNotification,
  ]);

  // Subscribe to active server room
  useEffect(() => {
    if (!open || !activeServerId || !idToken) return;
    void loadMessagesForServer(activeServerId);
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type: 'server:subscribe', serverId: activeServerId }));
    }
    return () => {
      if (ws && ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify({ type: 'server:unsubscribe', serverId: activeServerId }));
      }
    };
  }, [open, activeServerId, idToken, loadMessagesForServer]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [serverMessages]);

  const activeServer = servers.find((s) => s.id === activeServerId) || null;
  const myMemberRecord = serverMembers.find((m) => m.uid === currentUid) || null;
  const canManageActiveGroup = Boolean(
    activeServer &&
      !activeServer.isDirectMessage &&
      (myMemberRecord?.role === 'owner' ||
        myMemberRecord?.role === 'admin' ||
        activeServer.ownerUid === currentUid)
  );

  useEffect(() => {
    if (activeServer) {
      setEditGroupName(activeServer.name);
      setEditGroupDesc(activeServer.description || '');
      setEditGroupEmoji(activeServer.iconEmoji || '🚀');
      setEditGroupAvatarUrl(activeServer.avatarUrl || '');
    }
    setGroupInfoOpen(false);
    setChatSearchOpen(false);
    setChatSearchQuery('');
  }, [activeServer?.id]);

  const handleDeleteMessage = async (messageId: string) => {
    if (!idToken || !activeServerId) return;
    try {
      await deleteServerMessageApi({ idToken, serverId: activeServerId, messageId });
      setServerMessages((prev) => prev.filter((m) => m.id !== messageId));
      showToast('ok', 'Message deleted.');
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Could not delete message.');
    }
  };

  const handleSaveGroupDetails = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!idToken || !activeServerId) return;
    setSavingGroupInfo(true);
    try {
      await updateServerDetailsApi({
        idToken,
        serverId: activeServerId,
        name: editGroupName.trim(),
        description: editGroupDesc.trim(),
        iconEmoji: editGroupEmoji,
        avatarUrl: editGroupAvatarUrl,
      });
      await loadServers();
      showToast('ok', 'Group details updated.');
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Could not update group.');
    } finally {
      setSavingGroupInfo(false);
    }
  };

  const handleUploadGroupAvatar = async (file: File) => {
    if (!idToken || !activeServerId) return;
    if (!file.type.startsWith('image/')) {
      showToast('err', 'Please select a PNG, JPG, WEBP, or GIF image for the group icon.');
      return;
    }
    setUploadingGroupAvatar(true);
    try {
      const uploaded = await uploadMediaFileApi(idToken, file);
      setEditGroupAvatarUrl(uploaded.url);
      await updateServerDetailsApi({
        idToken,
        serverId: activeServerId,
        avatarUrl: uploaded.url,
      });
      await loadServers();
      showToast('ok', 'Group profile image updated!');
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Could not upload group image.');
    } finally {
      setUploadingGroupAvatar(false);
    }
  };

  const handleToggleServerMute = async (serverId: string, currentlyMuted: boolean) => {
    if (!idToken) return;
    const nextMuted = !currentlyMuted;
    setServers((prev) =>
      prev.map((s) => (s.id === serverId ? { ...s, muted: nextMuted } : s))
    );
    try {
      await toggleServerMuteApi({ idToken, serverId, muted: nextMuted });
      showToast(
        'ok',
        nextMuted
          ? 'Notifications muted for this chat.'
          : 'Notifications unmuted for this chat.'
      );
    } catch (err) {
      setServers((prev) =>
        prev.map((s) => (s.id === serverId ? { ...s, muted: currentlyMuted } : s))
      );
      showToast('err', err instanceof Error ? err.message : 'Could not update mute setting.');
    }
  };

  const handleAddFriendToGroup = async (targetUid: string) => {
    if (!idToken || !activeServerId) return;
    try {
      await addServerMemberApi({ idToken, serverId: activeServerId, targetUid });
      await loadMessagesForServer(activeServerId);
      await loadServers();
      showToast('ok', 'Member added to group.');
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Could not add member.');
    }
  };

  const handleToggleMemberAdmin = async (targetUid: string, currentRole: string) => {
    if (!idToken || !activeServerId) return;
    const nextRole = currentRole === 'admin' ? 'member' : 'admin';
    try {
      await updateServerMemberRoleApi({
        idToken,
        serverId: activeServerId,
        targetUid,
        role: nextRole,
      });
      await loadMessagesForServer(activeServerId);
      showToast('ok', nextRole === 'admin' ? 'Promoted to group admin.' : 'Changed role to member.');
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Could not update role.');
    }
  };

  const handleRemoveOrLeaveMember = async (targetUid: string) => {
    if (!idToken || !activeServerId) return;
    try {
      await removeOrLeaveServerMemberApi({ idToken, serverId: activeServerId, targetUid });
      if (targetUid === currentUid) {
        setActiveServerId(null);
        setMobileChatPaneOpen(false);
        setGroupInfoOpen(false);
        await loadServers();
        showToast('ok', 'You left the group.');
      } else {
        await loadMessagesForServer(activeServerId);
        await loadServers();
        showToast('ok', 'Member removed from group.');
      }
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Could not update membership.');
    }
  };

  const handleBlockTargetUser = async (targetUid: string, label: string) => {
    if (!idToken || !targetUid || targetUid === currentUid) return;
    try {
      const next = await blockUserApi(idToken, targetUid);
      setBlockedUids(next);
      showToast('ok', `Blocked ${label}. They can no longer message or call you.`);
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Could not block user.');
    }
  };

  const handleUnblockTargetUser = async (targetUid: string) => {
    if (!idToken) return;
    try {
      const next = await unblockUserApi(idToken, targetUid);
      setBlockedUids(next);
      showToast('ok', 'User unblocked.');
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Could not unblock user.');
    }
  };

  const handleReportTarget = async (params: {
    targetUid: string;
    messageId?: string;
    label: string;
  }) => {
    if (!idToken || !params.targetUid) return;
    try {
      await reportUserApi({
        idToken,
        targetUid: params.targetUid,
        serverId: activeServerId || undefined,
        messageId: params.messageId,
        category: 'harassment',
        details: `Reported ${params.label} from APEXNOVA Communications Hub.`,
      });
      showToast('ok', 'Abuse report submitted for moderation review.');
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Could not submit report.');
    }
  };

  const handleUpdateCommsPref = async (patch: Partial<CommsPreferences>) => {
    if (!idToken) return;
    const optimistic = { ...commsPrefs, ...patch };
    setCommsPrefs(optimistic);
    try {
      const saved = await saveCommsPreferences(idToken, patch);
      setCommsPrefs(saved);
      showToast('ok', 'Privacy & notification settings saved.');
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Could not save settings.');
    }
  };

  const handleCreateServer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!idToken) return onRequireSignIn();
    try {
      const srv = await createChatServerApi({
        idToken,
        displayName: currentDisplayName,
        name: newServerName,
        description: newServerDesc,
        iconEmoji: newServerEmoji,
      });
      setNewServerName('');
      setNewServerDesc('');
      setShowCreateServer(false);
      await loadServers();
      setActiveServerId(srv.id);
      setMobileChatPaneOpen(true);
      showToast('ok', `Created private server "${srv.name}" — invite code: ${srv.inviteCode}`);
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Could not create server.');
    }
  };

  const handleJoinServer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!idToken) return onRequireSignIn();
    if (!joinCodeInput.trim()) return;
    try {
      const srv = await joinChatServerApi({
        idToken,
        displayName: currentDisplayName,
        inviteCode: joinCodeInput.trim(),
      });
      setJoinCodeInput('');
      await loadServers();
      setActiveServerId(srv.id);
      setMobileChatPaneOpen(true);
      showToast('ok', `Joined server "${srv.name}"!`);
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Invite code not found.');
    }
  };

  const handleUploadServerMedia = async (file: File) => {
    if (!idToken || !activeServerId) return;
    setUploadingServerMedia(true);
    try {
      const uploaded = await uploadMediaFileApi(idToken, file);
      const res = await sendServerMessageApi({
        idToken,
        displayName: currentDisplayName,
        serverId: activeServerId,
        content: serverMsgInput.trim() || `Shared ${uploaded.originalName}`,
        mediaUrl: uploaded.url,
        mediaType: uploaded.mediaType,
        mediaName: uploaded.originalName,
        mediaSizeBytes: uploaded.sizeBytes,
      });
      setServerMsgInput('');
      playUiSound('send');
      setServerMessages((prev) =>
        prev.some((m) => m.id === res.message.id) ? prev : [...prev, res.message]
      );
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Media upload failed.');
    } finally {
      setUploadingServerMedia(false);
    }
  };

  const handleRequestNotifications = async () => {
    const support = getPushSupportStatus();
    if (support.permission === 'unsupported') {
      setNotifPermission('unsupported');
      showToast('err', 'Browser push notifications are not supported in this browser.');
      return;
    }
    if (support.permission === 'denied') {
      setNotifPermission('denied');
      showToast(
        'err',
        'Notifications are blocked in your browser settings. Click the lock/site-info icon in the address bar to allow notifications.'
      );
      return;
    }
    setPushBusy(true);
    try {
      const result = await enablePhonePushNotifications(idToken);
      setNotifPermission(result.permission);
      setPushSubscribed(result.subscribed);
      if (result.ok) {
        playUiSound('success');
        showToast('ok', result.message);
      } else {
        showToast('err', result.message);
      }
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Could not enable push notifications.');
    } finally {
      setPushBusy(false);
    }
  };

  const handleSendTestPush = async () => {
    if (!idToken) return onRequireSignIn();
    setPushBusy(true);
    try {
      const res = await sendTestPhonePushApi(idToken);
      if (res.sent > 0) {
        showToast('ok', `Test Web Push delivered to ${res.sent} registered device(s)!`);
      } else {
        showToast(
          'err',
          'No active push subscription found on this device yet. Click "Enable Browser Push" first.'
        );
      }
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Could not send test push.');
    } finally {
      setPushBusy(false);
    }
  };

  const handleStartDirectChat = useCallback(
    async (targetUid: string, callMode?: 'voice' | 'video' | null) => {
      if (!idToken) return onRequireSignIn();
      try {
        const res = await openDirectMessageApi({
          idToken,
          displayName: currentDisplayName,
          targetUid,
        });
        await loadServers();
        setActiveServerId(res.server.id);
        setMobileChatPaneOpen(true);
        setTab('servers');
        playUiSound('pop');
        if (callMode) {
          setPendingAutoCallMode(callMode);
        }
      } catch (err) {
        showToast('err', err instanceof Error ? err.message : 'Unable to open direct chat.');
      }
    },
    [idToken, currentDisplayName, loadServers, onRequireSignIn, showToast]
  );

  // Auto-trigger voice/video call after switching to a DM room from Friends/Search
  useEffect(() => {
    if (!pendingAutoCallMode || tab !== 'servers' || !activeServerId) return;
    const mode = pendingAutoCallMode;
    setPendingAutoCallMode(null);
    const timer = window.setTimeout(() => {
      void joinCall(mode === 'video');
    }, 280);
    return () => window.clearTimeout(timer);
  }, [pendingAutoCallMode, tab, activeServerId, joinCall]);

  const handleCameraChatSnap = async (snap: CameraSnapResult) => {
    if (!idToken || !activeServerId) return;
    setUploadingServerMedia(true);
    try {
      const uploaded = await uploadMediaFileApi(idToken, snap.file);
      const res = await sendServerMessageApi({
        idToken,
        displayName: currentDisplayName,
        serverId: activeServerId,
        content: snap.caption || serverMsgInput.trim() || '📸 Snapped a live photo',
        mediaUrl: uploaded.url,
        mediaType: 'image',
        mediaName: uploaded.originalName,
        mediaSizeBytes: uploaded.sizeBytes,
        replyToMessageId: replyToMsg?.id ?? null,
        replyToPreview: replyToMsg ? `${replyToMsg.senderName}: ${replyToMsg.preview}` : null,
      });
      setServerMsgInput('');
      setReplyToMsg(null);
      playUiSound('send');
      setServerMessages((prev) =>
        prev.some((m) => m.id === res.message.id) ? prev : [...prev, res.message]
      );
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Could not send snapped photo.');
    } finally {
      setUploadingServerMedia(false);
    }
  };

  const handleSendStickerOrGif = async (payload: StickerPayloadData) => {
    if (!idToken || !activeServerId) return;
    setSendingServerMsg(true);
    try {
      const res = await sendServerMessageApi({
        idToken,
        displayName: currentDisplayName,
        serverId: activeServerId,
        content: '',
        mediaType: payload.kind,
        stickerPayload: serializeStickerPayload(payload),
        replyToMessageId: replyToMsg?.id ?? null,
        replyToPreview: replyToMsg ? `${replyToMsg.senderName}: ${replyToMsg.preview}` : null,
      });
      setReplyToMsg(null);
      playUiSound('pop');
      setServerMessages((prev) =>
        prev.some((m) => m.id === res.message.id) ? prev : [...prev, res.message]
      );
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Could not send sticker.');
    } finally {
      setSendingServerMsg(false);
    }
  };

  const handleReactMessage = async (messageId: string, emoji: string) => {
    if (!idToken || !activeServerId) return;
    try {
      playUiSound('click');
      const res = await reactToServerMessageApi({
        idToken,
        serverId: activeServerId,
        messageId,
        emoji,
      });
      setServerMessages((prev) =>
        prev.map((m) => (m.id === messageId ? { ...m, reactionsJson: res.reactions } : m))
      );
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Could not react.');
    }
  };

  const handleTranslateMessage = async (msg: ChatServerMessageItem) => {
    if (!idToken || !msg.content.trim()) return;
    setTranslatingId(msg.id);
    try {
      const res = await translateMessageTextApi({
        idToken,
        text: msg.content,
        targetLanguage: translateTargetLang,
      });
      setTranslatedMap((prev) => ({
        ...prev,
        [msg.id]: { lang: res.targetLanguage, text: res.translatedText },
      }));
      playUiSound('pop');
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Translation failed.');
    } finally {
      setTranslatingId(null);
    }
  };

  const handleCopyMessageText = (msg: ChatServerMessageItem) => {
    const txt = msg.content || msg.mediaName || 'APEXNOVA message';
    void navigator.clipboard.writeText(txt);
    playUiSound('copy');
    setCopiedMsgId(msg.id);
    window.setTimeout(() => setCopiedMsgId(null), 1600);
  };

  const handleShareMessage = async (msg: ChatServerMessageItem) => {
    const text = `${msg.senderName}${msg.senderUsername ? ` (@${msg.senderUsername})` : ''}: ${msg.content || 'Shared media on ApexNova AI'}`;
    if (navigator.share) {
      try {
        await navigator.share({ title: 'APEXNOVA Chat', text, url: window.location.origin });
        return;
      } catch {
        // fallback to clipboard
      }
    }
    void navigator.clipboard.writeText(text);
    playUiSound('copy');
    showToast('ok', 'Copied shareable message to clipboard!');
  };

  // Compute @mention autocomplete suggestions from active text
  const activeMentionMatch = /(?:^|\s)@([a-z0-9_]*)$/i.exec(serverMsgInput);
  const mentionSuggestions = activeMentionMatch
    ? (() => {
        const needle = activeMentionMatch[1].toLowerCase();
        const pool: Array<{ handle: string; label: string }> = [
          { handle: 'apex', label: 'ApexNova AI Co-Host' },
          { handle: 'apexnova', label: 'Official ApexNova AI' },
        ];
        for (const f of cachedFriends) {
          if (f.username && !pool.some((p) => p.handle === f.username)) {
            pool.push({ handle: f.username, label: f.displayName });
          }
        }
        return pool
          .filter(
            (p) =>
              p.handle.toLowerCase().includes(needle) || p.label.toLowerCase().includes(needle)
          )
          .slice(0, 5);
      })()
    : [];

  const insertMentionHandle = (handle: string) => {
    setServerMsgInput((prev) => prev.replace(/@([a-z0-9_]*)$/i, `@${handle} `));
    playUiSound('click');
  };

  const renderMessageContentWithMentions = (text: string, isMine: boolean) => {
    const parts = text.split(/(@[a-z][a-z0-9_]{1,23})/gi);
    return parts.map((part, idx) =>
      /^@[a-z][a-z0-9_]{1,23}$/i.test(part) ? (
        <button
          key={`${part}-${idx}`}
          type="button"
          onClick={() => {
            setServerMsgInput((prev) => `${prev}${prev.endsWith(' ') || !prev ? '' : ' '}${part} `);
            playUiSound('click');
          }}
          className={`inline-block px-1.5 py-0.5 mx-0.5 rounded-md font-bold text-[11px] transition ${
            isMine
              ? 'bg-white/25 text-white hover:bg-white/35'
              : 'bg-gradient-to-r from-[#2E7BFF]/20 to-[#9333EA]/20 text-indigo-600 dark:text-indigo-200 hover:brightness-110'
          }`}
          title={`Tag ${part}`}
        >
          {part}
        </button>
      ) : (
        <React.Fragment key={idx}>{part}</React.Fragment>
      )
    );
  };

  const handleSendServerMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!idToken || !activeServerId || !serverMsgInput.trim() || sendingServerMsg) return;
    const text = serverMsgInput.trim();
    const replySnapshot = replyToMsg;
    const targetServerId = activeServerId;
    setServerMsgInput('');
    setReplyToMsg(null);
    setSendingServerMsg(true);
    playUiSound('send');
    try {
      const res = await sendServerMessageApi({
        idToken,
        displayName: currentDisplayName,
        serverId: targetServerId,
        content: text,
        replyToMessageId: replySnapshot?.id ?? null,
        replyToPreview: replySnapshot ? `${replySnapshot.senderName}: ${replySnapshot.preview}` : null,
      });
      setServerMessages((prev) => {
        const next = prev.some((m) => m.id === res.message.id) ? prev : [...prev, res.message];
        if (res.aiMessage && !next.some((m) => m.id === res.aiMessage!.id)) {
          next.push(res.aiMessage);
        }
        return next;
      });
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : 'Message failed to send.';
      setFailedMessages((prev) => [
        ...prev,
        {
          tempId: `fail_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          serverId: targetServerId,
          text,
          replySnapshot,
          error: errMsg,
        },
      ]);
      showToast('err', `${errMsg} You can retry directly from the chat.`);
    } finally {
      setSendingServerMsg(false);
    }
  };

  const handleRetryFailedMessage = async (tempId: string) => {
    if (!idToken) return;
    const target = failedMessages.find((f) => f.tempId === tempId);
    if (!target) return;
    setFailedMessages((prev) => prev.filter((f) => f.tempId !== tempId));
    setSendingServerMsg(true);
    try {
      const res = await sendServerMessageApi({
        idToken,
        displayName: currentDisplayName,
        serverId: target.serverId,
        content: target.text,
        replyToMessageId: target.replySnapshot?.id ?? null,
        replyToPreview: target.replySnapshot
          ? `${target.replySnapshot.senderName}: ${target.replySnapshot.preview}`
          : null,
      });
      if (target.serverId === activeServerIdRef.current) {
        setServerMessages((prev) => {
          const next = prev.some((m) => m.id === res.message.id) ? prev : [...prev, res.message];
          if (res.aiMessage && !next.some((m) => m.id === res.aiMessage!.id)) {
            next.push(res.aiMessage);
          }
          return next;
        });
      }
      playUiSound('send');
      showToast('ok', 'Message delivered.');
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : 'Retry failed.';
      setFailedMessages((prev) => [...prev, { ...target, error: errMsg }]);
      showToast('err', errMsg);
    } finally {
      setSendingServerMsg(false);
    }
  };

  const handleDismissFailedMessage = (tempId: string) => {
    setFailedMessages((prev) => prev.filter((f) => f.tempId !== tempId));
  };

  const handlePublishAnnouncement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!idToken || !isOwnerAdmin) return;
    setAnnBusy(true);
    try {
      const created = await publishAnnouncement({
        idToken,
        displayName: currentDisplayName,
        title: annTitle,
        body: annBody,
        tag: annTag,
        pinned: annPinned,
      });
      setAnnouncementsList((prev) => [created, ...prev.filter((a) => a.id !== created.id)]);
      setAnnTitle('');
      setAnnBody('');
      showToast('ok', 'Announcement broadcast live to all connected users!');
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Failed to broadcast announcement.');
    } finally {
      setAnnBusy(false);
    }
  };

  const handlePublishShowcase = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!idToken) return onRequireSignIn();
    setPubBusy(true);
    try {
      const created = await publishSharedShowcase({
        idToken,
        displayName: currentDisplayName,
        kind: pubKind,
        title: pubTitle || (pubKind === 'chat' ? currentConversation?.title || 'Shared Chat' : ''),
        description: pubDesc,
        category: pubCategory,
        promptText: pubKind === 'prompt' ? pubPromptText : undefined,
        messages: pubKind === 'chat' ? currentConversation?.messages || [] : undefined,
      });
      setShowcaseItems((prev) => [created, ...prev]);
      setPubTitle('');
      setPubDesc('');
      setPubPromptText('');
      setShowPublishBox(false);
      showToast('ok', 'Published to the public APEXNOVA Shared Hub!');
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Unable to publish item.');
    } finally {
      setPubBusy(false);
    }
  };

  const handleSubmitFeedback = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!idToken) return onRequireSignIn();
    setFeedbackBusy(true);
    try {
      const next = await submitRewardFeedbackApi({
        idToken,
        displayName: currentDisplayName,
        rating: feedbackRating,
        comment: feedbackComment,
      });
      setRewardStatus(next);
      showToast('ok', 'Thank you! Your feedback has been saved and verified.');
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Could not save feedback.');
    } finally {
      setFeedbackBusy(false);
    }
  };

  const handleClaimReward = async () => {
    if (!idToken) return onRequireSignIn();
    setClaimBusy(true);
    try {
      const res = await claimFreeRewardApi(idToken, currentDisplayName);
      showToast('ok', `Unlocked: ${res.rewardTitle}!`);
      await loadRewardStatus();
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Requirements not yet complete.');
    } finally {
      setClaimBusy(false);
    }
  };

  const handleApplyReferralCode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!idToken || !manualRefInput.trim()) return;
    try {
      const res = await registerReferralCodeApi({
        idToken,
        displayName: currentDisplayName,
        referralCode: manualRefInput.trim(),
      });
      setManualRefInput('');
      showToast('ok', `Linked invite from ${res.referrerName || 'your friend'}!`);
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Could not apply invite code.');
    }
  };

  const copyInviteLink = (code: string, serverId: string) => {
    const link = `${window.location.origin}/app?joinServer=${encodeURIComponent(code)}`;
    void navigator.clipboard.writeText(link);
    setCopiedInviteId(serverId);
    setTimeout(() => setCopiedInviteId(null), 1800);
  };

  const copyReferralLink = (code: string) => {
    const link = `${window.location.origin}/app?ref=${encodeURIComponent(code)}`;
    void navigator.clipboard.writeText(link);
    setCopiedRefLink(true);
    setTimeout(() => setCopiedRefLink(false), 1800);
  };

  const onlineMinutes = rewardStatus ? Math.floor(rewardStatus.onlineSeconds / 60) : 0;
  const onlineRemainderSec = rewardStatus ? rewardStatus.onlineSeconds % 60 : 0;
  const onlinePct = rewardStatus
    ? Math.min(100, Math.round((rewardStatus.onlineSeconds / rewardStatus.requiredOnlineSeconds) * 100))
    : 0;

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          {...MOTION_MODAL_BACKDROP}
          className={`fixed inset-0 z-50 flex items-stretch sm:items-center justify-center bg-black/75 backdrop-blur-sm ${
            isFullscreen ? 'p-0' : 'p-0 sm:p-4'
          }`}
          role="dialog"
          aria-modal="true"
          aria-label="APEXNOVA Live Multiplayer Hub"
        >
          <motion.div
            {...MOTION_MODAL_PANEL}
            className={`w-full flex flex-col bg-white dark:bg-[#0B1120] text-slate-900 dark:text-[#F4F7FC] shadow-2xl overflow-hidden overflow-x-hidden ${
              isFullscreen
                ? 'h-[100dvh] max-w-none rounded-none border-0'
                : 'h-[100dvh] rounded-none border-0 sm:h-[88dvh] sm:max-w-5xl sm:rounded-2xl sm:border sm:border-slate-200 sm:dark:border-[#1E2B4A]'
            }`}
          >
        {/* Header — hidden on mobile while inside an active full-screen chat room */}
        <div
          className={`shrink-0 px-3 sm:px-5 py-2.5 sm:py-3.5 border-b border-indigo-400/25 bg-gradient-to-r from-[#2E7BFF]/12 via-[#6D4AFF]/12 to-[#9333EA]/12 items-center justify-between gap-2 ${
            tab === 'servers' && mobileChatPaneOpen && activeServer ? 'hidden md:flex' : 'flex'
          }`}
        >
          <div className="flex-1 min-w-0">
            <h2 className="font-display text-sm sm:text-lg font-extrabold flex items-center gap-1.5 min-w-0">
              <span className="bg-gradient-to-r from-[#2E7BFF] via-[#6D4AFF] to-[#9333EA] bg-clip-text text-transparent truncate">
                APEXNOVA Social &amp; Live Hub
              </span>
              {socialProfile?.username && (
                <span className="text-[10px] sm:text-[11px] font-bold px-2 py-0.5 rounded-full bg-indigo-500/15 text-indigo-600 dark:text-indigo-200 border border-indigo-400/30 max-w-[110px] sm:max-w-[160px] truncate shrink-0">
                  @{socialProfile.username}
                </span>
              )}
            </h2>
            <p className="text-[11px] sm:text-xs text-slate-500 dark:text-indigo-200/75 truncate">
              @Usernames · Friends &amp; Stories · Calls · Servers{isOwnerAdmin ? ` · ${onlinePlatformCount} online` : ''}
            </p>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            {onOpenPlusBenefits && (
              <button
                type="button"
                onClick={onOpenPlusBenefits}
                className="hidden sm:inline-flex items-center gap-1.5 h-8 px-3 rounded-xl bg-gradient-to-r from-[#2E7BFF]/15 to-[#9333EA]/15 border border-indigo-400/35 text-xs font-bold text-indigo-700 dark:text-indigo-200 hover:brightness-110 transition whitespace-nowrap"
              >
                <Crown className="w-3.5 h-3.5 text-amber-500" />
                <span>Explore Plus Benefits</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setIsFullscreen((v) => !v)}
              className="hidden sm:inline-flex w-9 h-9 rounded-xl items-center justify-center text-slate-500 hover:bg-indigo-500/15 dark:text-indigo-200"
              aria-label={isFullscreen ? 'Exit fullscreen' : 'Fullscreen'}
              title={isFullscreen ? 'Exit fullscreen' : 'Expand to fullscreen'}
            >
              {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="w-9 h-9 rounded-xl flex items-center justify-center text-slate-500 hover:bg-indigo-500/15 dark:text-indigo-200"
              aria-label="Close Live Hub"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Navigation Tabs — hidden on mobile while inside an active full-screen chat room */}
        <div
          className={`shrink-0 px-2.5 sm:px-5 py-2 sm:py-2.5 border-b border-indigo-400/20 bg-slate-50/70 dark:bg-[#090F22] items-center gap-1 sm:gap-1.5 overflow-x-auto no-scrollbar ${
            tab === 'servers' && mobileChatPaneOpen && activeServer ? 'hidden md:flex' : 'flex'
          }`}
        >
          {(
            [
              { id: 'friends' as const, label: 'Friends & Stories', shortLabel: 'Friends', icon: AtSign },
              { id: 'servers' as const, label: 'Chats & Groups', shortLabel: 'Chats', icon: Users },
              { id: 'calls' as const, label: 'Calls', shortLabel: 'Calls', icon: PhoneCall },
              { id: 'privacy' as const, label: 'Privacy & Safety', shortLabel: 'Safety', icon: Shield },
              { id: 'announcements' as const, label: 'Announcements', shortLabel: 'News', icon: Megaphone },
              { id: 'showcase' as const, label: 'Shared Hub', shortLabel: 'Shared', icon: Share2 },
              { id: 'rewards' as const, label: 'Free Reward', shortLabel: 'Reward', icon: Gift },
            ]
          ).map((t) => {
            const Icon = t.icon;
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  setTab(t.id);
                  setStatusBanner(null);
                  if (t.id !== 'servers') setMobileChatPaneOpen(false);
                }}
                className={`min-h-[34px] sm:min-h-[38px] px-2.5 sm:px-3.5 rounded-xl text-[11px] sm:text-xs font-bold whitespace-nowrap shrink-0 inline-flex items-center gap-1 sm:gap-1.5 transition-all ${
                  active
                    ? 'bg-gradient-to-r from-[#2E7BFF] via-[#6D4AFF] to-[#9333EA] text-white shadow-[0_6px_18px_rgba(109,74,255,0.4)]'
                    : 'text-slate-600 dark:text-[#9AA9C6] hover:bg-indigo-500/12 dark:hover:text-white'
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span className="sm:hidden">{t.shortLabel}</span>
                <span className="hidden sm:inline">{t.label}</span>
              </button>
            );
          })}
        </div>

        {wsStatus === 'reconnecting' && (
          <div className="shrink-0 mx-4 sm:mx-5 mt-2.5 rounded-xl px-3.5 py-2 text-xs bg-amber-500/12 border border-amber-500/30 text-amber-700 dark:text-amber-300 flex items-center gap-2">
            <WifiOff className="w-3.5 h-3.5 shrink-0" />
            <span>Live connection dropped — reconnecting messaging &amp; call signaling…</span>
          </div>
        )}

        {/* Global Incoming Call Ringing Banner (visible across every tab in the Hub) */}
        {incomingCall && !inCall && (
          <div className="shrink-0 mx-4 sm:mx-5 mt-2.5 rounded-2xl border border-emerald-500/45 bg-emerald-500/15 px-4 py-2.5 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs font-bold text-emerald-700 dark:text-emerald-300">
              <PhoneCall className="w-4 h-4 animate-bounce shrink-0" />
              <span>
                {incomingCall.callerName} is calling ({incomingCall.videoEnabled ? 'Video' : 'Voice'})
                {incomingCall.serverName ? ` in ${incomingCall.serverName}` : ''}…
              </span>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={acceptIncomingCall}
                className="h-8 px-3.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold"
              >
                Accept
              </button>
              <button
                type="button"
                onClick={declineIncomingCall}
                className="h-8 px-3 rounded-lg bg-red-600/90 hover:bg-red-700 text-white text-xs font-semibold"
              >
                Decline
              </button>
            </div>
          </div>
        )}

        {statusBanner && (
          <div
            className={`shrink-0 mx-4 sm:mx-5 mt-3 rounded-xl px-3.5 py-2.5 text-xs flex items-center justify-between gap-2 ${
              statusBanner.kind === 'ok'
                ? 'bg-emerald-500/12 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300'
                : 'bg-red-500/12 border border-red-500/30 text-red-600 dark:text-red-300'
            }`}
          >
            <span>{statusBanner.text}</span>
            <button
              type="button"
              onClick={() => setStatusBanner(null)}
              className="opacity-70 hover:opacity-100"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* TAB 0: FRIENDS, UNIQUE @USERNAMES, PEOPLE SEARCH & 24H STORIES */}
        {tab === 'friends' && (
          <SocialFriendsPanel
            idToken={idToken}
            socialProfile={socialProfile}
            onOpenUsernameModal={() => onOpenUsernameModal?.()}
            onRequireSignIn={onRequireSignIn}
            onStartDirectChat={handleStartDirectChat}
            onNotify={showToast}
            onFriendsLoaded={setCachedFriends}
            onOpenPlusBenefits={onOpenPlusBenefits}
            onOpenThemeCustomizer={onOpenThemeCustomizer}
          />
        )}

        {/* TAB 1: DIRECT CHATS (1-ON-1) & INVITE-ONLY MULTIPLAYER CHAT SERVERS */}
        {tab === 'servers' && (
          <div className="flex-1 min-h-0 flex flex-col md:flex-row overflow-hidden">
            {!idToken ? (
              <div className="flex-1 flex flex-col items-center justify-center p-8 text-center space-y-3">
                <Users className="w-10 h-10 text-[#2E7BFF]" />
                <div className="text-base font-bold">Sign in to Create or Join Chat Servers</div>
                <p className="text-xs text-slate-500 dark:text-[#8E9FBE] max-w-sm">
                  Build private invite-only chat servers with friends, see who is live online, and tag <code className="font-mono">@apex</code> to bring ApexNova AI directly into your group chat.
                </p>
                <button
                  type="button"
                  onClick={onRequireSignIn}
                  className="px-5 h-10 rounded-xl bg-[#2E7BFF] hover:bg-[#1E6BFF] text-white text-xs font-semibold"
                >
                  Sign In to Continue
                </button>
              </div>
            ) : (
              <>
                {/* Left Server Sidebar — full-screen list on mobile until a chat is tapped */}
                <div
                  className={`w-full md:w-72 shrink-0 md:border-r border-slate-200 dark:border-[#1C2742] p-3 sm:p-3.5 space-y-3 overflow-y-auto overflow-x-hidden bg-slate-50/50 dark:bg-[#090F1E] ${
                    mobileChatPaneOpen && activeServer ? 'hidden md:block' : 'block flex-1 md:flex-none'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-500 dark:text-[#8E9FBE] uppercase tracking-wider">
                      Your Servers ({servers.length})
                    </span>
                    <button
                      type="button"
                      onClick={() => setShowCreateServer((v) => !v)}
                      className="px-2.5 h-8 rounded-lg bg-[#2E7BFF] text-white text-xs font-semibold inline-flex items-center gap-1"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>New</span>
                    </button>
                  </div>

                  {showCreateServer && (
                    <form
                      onSubmit={handleCreateServer}
                      className="rounded-xl border border-[#2E7BFF]/40 bg-white dark:bg-[#0E162B] p-3 space-y-2.5"
                    >
                      <div className="flex flex-wrap gap-1">
                        {SERVER_EMOJIS.map((em) => (
                          <button
                            key={em}
                            type="button"
                            onClick={() => setNewServerEmoji(em)}
                            className={`w-7 h-7 rounded-lg text-sm ${
                              newServerEmoji === em ? 'bg-[#2E7BFF]/20 ring-1 ring-[#2E7BFF]' : 'hover:bg-slate-100 dark:hover:bg-[#162241]'
                            }`}
                          >
                            {em}
                          </button>
                        ))}
                      </div>
                      <input
                        type="text"
                        required
                        value={newServerName}
                        onChange={(e) => setNewServerName(e.target.value)}
                        placeholder="Server name (e.g., Study Squad)"
                        maxLength={64}
                        className="w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-[#1E2B4A] bg-slate-50 dark:bg-[#090F1E] text-xs focus:outline-none focus:border-[#2E7BFF]"
                      />
                      <input
                        type="text"
                        value={newServerDesc}
                        onChange={(e) => setNewServerDesc(e.target.value)}
                        placeholder="Short description (optional)"
                        maxLength={180}
                        className="w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-[#1E2B4A] bg-slate-50 dark:bg-[#090F1E] text-xs focus:outline-none focus:border-[#2E7BFF]"
                      />
                      <button
                        type="submit"
                        className="w-full h-9 rounded-lg bg-[#2E7BFF] text-white text-xs font-semibold"
                      >
                        Create Invite-Only Server
                      </button>
                    </form>
                  )}

                  {/* Join by Invite Code */}
                  <form onSubmit={handleJoinServer} className="flex gap-1.5">
                    <input
                      type="text"
                      value={joinCodeInput}
                      onChange={(e) => setJoinCodeInput(e.target.value.toUpperCase())}
                      placeholder="Join code (SRV-...)"
                      className="flex-1 min-w-0 h-9 px-2.5 rounded-lg border border-slate-200 dark:border-[#1E2B4A] bg-white dark:bg-[#0E162B] text-xs font-mono focus:outline-none focus:border-[#2E7BFF]"
                    />
                    <button
                      type="submit"
                      className="px-3 h-9 rounded-lg border border-slate-300 dark:border-[#243459] text-xs font-semibold hover:bg-slate-100 dark:hover:bg-[#141F3A]"
                    >
                      Join
                    </button>
                  </form>

                  {/* WhatsApp-Style Filter Chips: All · Unread · Favourites · Groups */}
                  {servers.length > 0 && (() => {
                    const nowMs = Date.now();
                    const isHiddenSrv = (id: string) => {
                      const until = hiddenChatSchedule[id];
                      return until !== undefined && (until === 0 || until > nowMs);
                    };
                    const hiddenCount = servers.filter((s) => isHiddenSrv(s.id)).length;
                    const unreadTotal = servers.filter((s) => (s.unreadCount || 0) > 0 && !isHiddenSrv(s.id)).length;
                    const favCount = servers.filter((s) => pinnedChatIds.includes(s.id) && !isHiddenSrv(s.id)).length;
                    const groupsCount = servers.filter((s) => !s.isDirectMessage && !isHiddenSrv(s.id)).length;

                    const visibleServers = [...servers]
                      .filter((s) => (showHiddenChats ? isHiddenSrv(s.id) : !isHiddenSrv(s.id)))
                      .filter((s) => {
                        if (chatFilterTab === 'unread') return (s.unreadCount || 0) > 0;
                        if (chatFilterTab === 'favourites') return pinnedChatIds.includes(s.id);
                        if (chatFilterTab === 'groups') return !s.isDirectMessage;
                        return true;
                      })
                      .sort((a, b) => {
                        const aPin = pinnedChatIds.includes(a.id) ? 1 : 0;
                        const bPin = pinnedChatIds.includes(b.id) ? 1 : 0;
                        return bPin - aPin;
                      });

                    return (
                      <div className="space-y-3">
                        <div className="flex items-center gap-1 overflow-x-auto no-scrollbar pb-0.5">
                          {(
                            [
                              { id: 'all' as const, label: 'All' },
                              { id: 'unread' as const, label: unreadTotal > 0 ? `Unread ${unreadTotal}` : 'Unread' },
                              { id: 'favourites' as const, label: favCount > 0 ? `Favourites ${favCount}` : 'Favourites' },
                              { id: 'groups' as const, label: groupsCount > 0 ? `Groups ${groupsCount}` : 'Groups' },
                            ]
                          ).map((chip) => (
                            <button
                              key={chip.id}
                              type="button"
                              onClick={() => {
                                setShowHiddenChats(false);
                                setChatFilterTab(chip.id);
                              }}
                              className={`px-2.5 py-1 rounded-full text-[11px] font-bold whitespace-nowrap transition ${
                                !showHiddenChats && chatFilterTab === chip.id
                                  ? 'bg-emerald-500/20 border border-emerald-500/45 text-emerald-700 dark:text-emerald-300'
                                  : 'bg-slate-100 dark:bg-[#111A33] border border-transparent text-slate-600 dark:text-[#94A3C2] hover:text-slate-900 dark:hover:text-white'
                              }`}
                            >
                              {chip.label}
                            </button>
                          ))}
                          {hiddenCount > 0 && (
                            <button
                              type="button"
                              onClick={() => setShowHiddenChats((v) => !v)}
                              className={`px-2.5 py-1 rounded-full text-[11px] font-bold whitespace-nowrap inline-flex items-center gap-1 transition ${
                                showHiddenChats
                                  ? 'bg-amber-500/20 border border-amber-500/45 text-amber-700 dark:text-amber-300'
                                  : 'bg-slate-100 dark:bg-[#111A33] text-slate-500 dark:text-[#8E9FBE]'
                              }`}
                            >
                              <EyeOff className="w-3 h-3" />
                              <span>Hidden ({hiddenCount})</span>
                            </button>
                          )}
                        </div>

                        {visibleServers.length === 0 ? (
                          <p className="text-xs text-slate-500 dark:text-[#8E9FBE] py-4 text-center">
                            {showHiddenChats
                              ? 'No hidden chats.'
                              : chatFilterTab === 'favourites'
                              ? 'Pin any chat to add it to Favourites.'
                              : `No chats match the ${chatFilterTab} filter.`}
                          </p>
                        ) : (
                          <>
                            {visibleServers.some((s) => s.isDirectMessage) && (
                              <div className="space-y-1.5">
                                <div className="text-[10px] font-extrabold uppercase tracking-wider text-purple-500 dark:text-purple-300 px-1">
                                  Direct Chats (1-on-1)
                                </div>
                                {visibleServers
                                  .filter((s) => s.isDirectMessage)
                                  .map((srv) => {
                                    const isPinned = pinnedChatIds.includes(srv.id);
                                    const hiddenUntil = hiddenChatSchedule[srv.id];
                                    return (
                                      <div key={srv.id} className="group/item relative flex items-stretch gap-1">
                                        <button
                                          type="button"
                                          onClick={() => {
                                            setActiveServerId(srv.id);
                                            setMobileChatPaneOpen(true);
                                          }}
                                          className={`flex-1 min-w-0 text-left p-2.5 rounded-xl border transition-all ${
                                            activeServerId === srv.id
                                              ? 'border-[#6D4AFF] bg-gradient-to-r from-[#2E7BFF]/15 to-[#9333EA]/15 shadow-sm'
                                              : 'border-slate-200 dark:border-[#1C2742] hover:bg-white dark:hover:bg-[#111B33]'
                                          }`}
                                        >
                                          <div className="flex items-center justify-between gap-2">
                                            <span className="text-xs sm:text-sm font-bold truncate flex items-center gap-1.5">
                                              <span
                                                className={`w-2 h-2 rounded-full shrink-0 ${
                                                  srv.onlineCount > 0 ? 'bg-emerald-500' : 'bg-slate-400/70'
                                                }`}
                                                title={srv.onlineCount > 0 ? 'Online' : 'Offline'}
                                              />
                                              <span className="truncate">{srv.name}</span>
                                            </span>
                                            <div className="flex items-center gap-1 shrink-0">
                                              {isPinned && (
                                                <Pin className="w-3 h-3 text-[#2E7BFF]" aria-label="Pinned" />
                                              )}
                                              {(srv.muted || hiddenUntil !== undefined) && (
                                                <BellOff className="w-3 h-3 text-slate-400" aria-label="Muted" />
                                              )}
                                              {Boolean(srv.unreadCount && srv.unreadCount > 0) && (
                                                <span className="px-1.5 py-0.5 rounded-full bg-emerald-500 text-white text-[10px] font-bold tabular-nums">
                                                  {srv.unreadCount! > 99 ? '99+' : srv.unreadCount}
                                                </span>
                                              )}
                                            </div>
                                          </div>
                                          <div className="text-[11px] text-slate-400 dark:text-indigo-300/70 truncate mt-0.5">
                                            {srv.lastMessagePreview || srv.description}
                                          </div>
                                        </button>
                                        <div className="flex flex-col justify-center gap-0.5">
                                          <button
                                            type="button"
                                            onClick={() => togglePinChat(srv.id)}
                                            title={isPinned ? 'Unpin chat' : 'Pin chat to top'}
                                            className={`w-6 h-6 rounded-md flex items-center justify-center transition ${
                                              isPinned
                                                ? 'text-[#2E7BFF] bg-[#2E7BFF]/12'
                                                : 'text-slate-400 hover:text-[#2E7BFF]'
                                            }`}
                                          >
                                            <Pin className="w-3 h-3" />
                                          </button>
                                          {hiddenUntil !== undefined ? (
                                            <button
                                              type="button"
                                              onClick={() => scheduleHideChat(srv.id, null)}
                                              title="Unhide chat"
                                              className="w-6 h-6 rounded-md flex items-center justify-center text-amber-500 hover:bg-amber-500/10"
                                            >
                                              <Eye className="w-3 h-3" />
                                            </button>
                                          ) : null}
                                        </div>
                                      </div>
                                    );
                                  })}
                              </div>
                            )}

                            {visibleServers.some((s) => !s.isDirectMessage) && (
                              <div className="space-y-1.5">
                                <div className="text-[10px] font-extrabold uppercase tracking-wider text-blue-500 dark:text-sky-300 px-1">
                                  Group Servers
                                </div>
                                {visibleServers
                                  .filter((s) => !s.isDirectMessage)
                                  .map((srv) => {
                                    const isPinned = pinnedChatIds.includes(srv.id);
                                    const hiddenUntil = hiddenChatSchedule[srv.id];
                                    return (
                                      <div key={srv.id} className="group/item relative flex items-stretch gap-1">
                                        <button
                                          type="button"
                                          onClick={() => {
                                            setActiveServerId(srv.id);
                                            setMobileChatPaneOpen(true);
                                          }}
                                          className={`flex-1 min-w-0 text-left p-2.5 rounded-xl border transition-all ${
                                            activeServerId === srv.id
                                              ? 'border-[#6D4AFF] bg-gradient-to-r from-[#2E7BFF]/15 to-[#9333EA]/15 shadow-sm'
                                              : 'border-slate-200 dark:border-[#1C2742] hover:bg-white dark:hover:bg-[#111B33]'
                                          }`}
                                        >
                                          <div className="flex items-center justify-between gap-2">
                                            <span className="text-xs sm:text-sm font-semibold truncate flex items-center gap-1.5">
                                              {srv.avatarUrl ? (
                                                <img
                                                  src={srv.avatarUrl}
                                                  alt={srv.name}
                                                  className="w-5 h-5 rounded-md object-cover shrink-0"
                                                />
                                              ) : (
                                                <span>{srv.iconEmoji}</span>
                                              )}
                                              <span className="truncate">{srv.name}</span>
                                            </span>
                                            <div className="flex items-center gap-1 shrink-0">
                                              {isPinned && (
                                                <Pin className="w-3 h-3 text-[#2E7BFF]" aria-label="Pinned" />
                                              )}
                                              {(srv.muted || hiddenUntil !== undefined) && (
                                                <BellOff className="w-3 h-3 text-slate-400" aria-label="Muted" />
                                              )}
                                              {Boolean(srv.unreadCount && srv.unreadCount > 0) && (
                                                <span className="px-1.5 py-0.5 rounded-full bg-emerald-500 text-white text-[10px] font-bold tabular-nums">
                                                  {srv.unreadCount! > 99 ? '99+' : srv.unreadCount}
                                                </span>
                                              )}
                                              <span className="text-[10px] font-semibold text-emerald-600 dark:text-emerald-400 tabular-nums">
                                                {srv.memberCount}
                                              </span>
                                            </div>
                                          </div>
                                          <div className="text-[11px] text-slate-400 dark:text-[#6E80A3] truncate mt-0.5">
                                            {srv.lastMessagePreview || srv.inviteCode}
                                          </div>
                                        </button>
                                        <div className="flex flex-col justify-center gap-0.5">
                                          <button
                                            type="button"
                                            onClick={() => togglePinChat(srv.id)}
                                            title={isPinned ? 'Unpin chat' : 'Pin chat to top'}
                                            className={`w-6 h-6 rounded-md flex items-center justify-center transition ${
                                              isPinned
                                                ? 'text-[#2E7BFF] bg-[#2E7BFF]/12'
                                                : 'text-slate-400 hover:text-[#2E7BFF]'
                                            }`}
                                          >
                                            <Pin className="w-3 h-3" />
                                          </button>
                                          {hiddenUntil !== undefined ? (
                                            <button
                                              type="button"
                                              onClick={() => scheduleHideChat(srv.id, null)}
                                              title="Unhide chat"
                                              className="w-6 h-6 rounded-md flex items-center justify-center text-amber-500 hover:bg-amber-500/10"
                                            >
                                              <Eye className="w-3 h-3" />
                                            </button>
                                          ) : null}
                                        </div>
                                      </div>
                                    );
                                  })}
                              </div>
                            )}
                          </>
                        )}
                      </div>
                    );
                  })()}

                  {serversLoading && servers.length === 0 && (
                    <div className="py-6 flex justify-center">
                      <Loader2 className="w-5 h-5 animate-spin text-[#6D4AFF]" />
                    </div>
                  )}
                  {!serversLoading && servers.length === 0 && (
                    <p className="text-xs text-slate-500 dark:text-[#8E9FBE] py-4 text-center">
                      Create a group server, enter an invite code, or search friends in the Friends &amp; Stories tab to start a 1-on-1 chat!
                    </p>
                  )}
                </div>

                {/* Right Active Server Chat Room — full-screen on mobile when a chat is open */}
                <div
                  className={`flex-1 min-w-0 min-h-0 flex-col overflow-hidden overflow-x-hidden ${
                    mobileChatPaneOpen && activeServer ? 'flex' : 'hidden md:flex'
                  }`}
                >
                  {activeServer ? (
                    <>
                      <div className="shrink-0 px-2.5 sm:px-4 py-2.5 sm:py-3 border-b border-slate-200 dark:border-[#1C2742] bg-white dark:bg-[#0B1120] flex items-center justify-between gap-2">
                        <div className="min-w-0 flex items-center gap-2 flex-1">
                          <button
                            type="button"
                            onClick={() => setMobileChatPaneOpen(false)}
                            aria-label="Back to chats list"
                            className="md:hidden w-8 h-8 rounded-xl bg-slate-100 dark:bg-[#141F3A] text-slate-700 dark:text-[#DCE5F5] flex items-center justify-center shrink-0"
                          >
                            <ArrowLeft className="w-4 h-4" />
                          </button>
                          {activeServer.avatarUrl ? (
                            <img
                              src={activeServer.avatarUrl}
                              alt={activeServer.name}
                              className="w-8 h-8 rounded-xl object-cover shrink-0 border border-indigo-400/30"
                            />
                          ) : null}
                          <div className="min-w-0 flex-1">
                            <div className="text-sm font-bold truncate flex items-center gap-1.5">
                              <span className="truncate">
                                {!activeServer.avatarUrl ? `${activeServer.iconEmoji} ` : ''}
                                {activeServer.name}
                              </span>
                              {activeServer.muted && (
                                <BellOff className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                              )}
                            </div>
                            <div className="text-[10px] sm:text-[11px] text-slate-500 dark:text-[#8E9FBE] truncate">
                              {serverOnlineMembers.length} live · Tag{' '}
                              <code className="font-mono text-[#2E7BFF]">@apex</code> for AI
                            </div>
                          </div>
                        </div>
                        <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
                          {!inCall ? (
                            <>
                              <button
                                type="button"
                                onClick={() => void joinCall(false)}
                                className="w-8 h-8 sm:w-auto sm:px-2.5 rounded-lg bg-emerald-500/15 border border-emerald-500/35 text-emerald-600 dark:text-emerald-300 text-xs font-semibold inline-flex items-center justify-center gap-1 hover:bg-emerald-500/25 shrink-0"
                                title="Start or join live Voice Call"
                                aria-label="Start Voice Call"
                              >
                                <Phone className="w-3.5 h-3.5" />
                                <span className="hidden sm:inline">Voice Call</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => void joinCall(true)}
                                className="w-8 h-8 sm:w-auto sm:px-2.5 rounded-lg bg-violet-500/15 border border-violet-500/35 text-violet-600 dark:text-violet-300 text-xs font-semibold inline-flex items-center justify-center gap-1 hover:bg-violet-500/25 shrink-0"
                                title="Start or join live Video Call"
                                aria-label="Start Video Call"
                              >
                                <Video className="w-3.5 h-3.5" />
                                <span className="hidden sm:inline">Video Call</span>
                              </button>
                            </>
                          ) : (
                            <button
                              type="button"
                              onClick={leaveCall}
                              className="h-8 px-2.5 sm:px-3 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-bold inline-flex items-center gap-1 shrink-0"
                            >
                              <PhoneOff className="w-3.5 h-3.5" />
                              <span className="hidden sm:inline">End Call</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => setChatSearchOpen((v) => !v)}
                            className={`w-8 h-8 rounded-lg border text-xs font-semibold inline-flex items-center justify-center shrink-0 ${
                              chatSearchOpen
                                ? 'border-[#2E7BFF] bg-[#2E7BFF]/15 text-[#2E7BFF]'
                                : 'border-slate-200 dark:border-[#243459] text-slate-600 dark:text-[#94A6C9] hover:border-[#2E7BFF]'
                            }`}
                            title="Search messages in this chat"
                            aria-label="Search messages"
                          >
                            <Search className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setGroupInfoOpen((v) => !v)}
                            className={`w-8 h-8 sm:w-auto sm:px-2.5 rounded-lg border text-xs font-semibold inline-flex items-center justify-center gap-1 shrink-0 ${
                              groupInfoOpen
                                ? 'border-[#6D4AFF] bg-[#6D4AFF]/15 text-[#6D4AFF] dark:text-indigo-300'
                                : 'border-slate-200 dark:border-[#243459] text-slate-600 dark:text-[#94A6C9] hover:border-[#6D4AFF]'
                            }`}
                            title="Room info, members & safety controls"
                            aria-label="Chat info"
                          >
                            <Info className="w-3.5 h-3.5" />
                            <span className="hidden sm:inline">Info</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleRequestNotifications()}
                            className={`hidden sm:inline-flex w-8 h-8 rounded-lg border text-xs font-semibold items-center justify-center shrink-0 ${
                              notifPermission === 'granted'
                                ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-300'
                                : 'border-slate-200 dark:border-[#243459] text-slate-600 dark:text-[#94A6C9] hover:border-[#2E7BFF]'
                            }`}
                            title="Enable live message & call notifications"
                            aria-label="Enable notifications"
                          >
                            <Bell className="w-3.5 h-3.5" />
                          </button>
                          {!activeServer.isDirectMessage && (
                            <button
                              type="button"
                              onClick={() => copyInviteLink(activeServer.inviteCode, activeServer.id)}
                              className="hidden sm:inline-flex h-8 px-3 rounded-lg border border-[#2E7BFF]/35 bg-[#2E7BFF]/10 text-[#1D64E8] dark:text-[#7EB0FF] text-xs font-semibold items-center gap-1.5 shrink-0"
                            >
                              {copiedInviteId === activeServer.id ? (
                                <>
                                  <Check className="w-3.5 h-3.5" />
                                  <span>Copied</span>
                                </>
                              ) : (
                                <>
                                  <Link2 className="w-3.5 h-3.5" />
                                  <span>Invite ({activeServer.inviteCode})</span>
                                </>
                              )}
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={onClose}
                            aria-label="Close Live Hub"
                            className="md:hidden w-8 h-8 rounded-lg border border-slate-200 dark:border-[#243459] text-slate-500 dark:text-[#94A6C9] inline-flex items-center justify-center shrink-0"
                          >
                            <X className="w-4 h-4" />
                          </button>
                        </div>
                      </div>

                      {/* In-Chat Message Search Bar */}
                      {chatSearchOpen && (
                        <div className="shrink-0 px-4 py-2 border-b border-slate-200 dark:border-[#1C2742] bg-slate-50/80 dark:bg-[#0D152A] flex items-center gap-2">
                          <Search className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                          <input
                            type="text"
                            value={chatSearchQuery}
                            onChange={(e) => setChatSearchQuery(e.target.value)}
                            placeholder="Search messages or sender names in this room…"
                            className="flex-1 bg-transparent text-xs focus:outline-none"
                          />
                          {chatSearchQuery && (
                            <button
                              type="button"
                              onClick={() => setChatSearchQuery('')}
                              className="text-slate-400 hover:text-slate-700 dark:hover:text-white"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      )}

                      {/* Room / Group Info, Admin & Safety Drawer */}
                      {groupInfoOpen && (
                        <div className="shrink-0 max-h-80 overflow-y-auto px-4 py-3 border-b border-indigo-400/25 bg-slate-50/95 dark:bg-[#0C142B] space-y-3">
                          <div className="flex items-center justify-between gap-2">
                            <div className="text-xs font-bold flex items-center gap-1.5">
                              <SlidersHorizontal className="w-3.5 h-3.5 text-[#6D4AFF]" />
                              <span>
                                {activeServer.isDirectMessage
                                  ? 'Direct Chat Info & Safety'
                                  : `Group Info & Members (${serverMembers.length})`}
                              </span>
                            </div>
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() =>
                                  void handleToggleServerMute(activeServer.id, Boolean(activeServer.muted))
                                }
                                className={`h-7 px-2.5 rounded-lg border text-[11px] font-semibold inline-flex items-center gap-1 ${
                                  activeServer.muted
                                    ? 'border-amber-500/40 bg-amber-500/10 text-amber-600 dark:text-amber-300'
                                    : 'border-slate-200 dark:border-[#243459] text-slate-600 dark:text-[#94A6C9] hover:border-[#2E7BFF]'
                                }`}
                              >
                                {activeServer.muted ? (
                                  <>
                                    <BellOff className="w-3 h-3" />
                                    <span>Muted</span>
                                  </>
                                ) : (
                                  <>
                                    <Bell className="w-3 h-3" />
                                    <span>Mute Alerts</span>
                                  </>
                                )}
                              </button>
                              <button
                                type="button"
                                onClick={() => setGroupInfoOpen(false)}
                                className="text-slate-400 hover:text-slate-700 dark:hover:text-white"
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>

                          {/* Scheduled Mute / Hide Chat + 6 Default Reactions + Theme Personalization */}
                          <div className="rounded-xl border border-indigo-400/25 bg-white dark:bg-[#0F1833] p-3 space-y-2.5">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="text-[11px] font-bold text-slate-600 dark:text-indigo-200 inline-flex items-center gap-1.5">
                                <Clock className="w-3.5 h-3.5 text-[#2E7BFF]" />
                                <span>Protect Time: Scheduled Hide / Mute</span>
                              </span>
                              <div className="flex flex-wrap items-center gap-1">
                                {(
                                  [
                                    { label: '1h', mins: 60 },
                                    { label: '8h Sleep', mins: 480 },
                                    { label: '24h', mins: 1440 },
                                    { label: 'Hide Always', mins: 0 },
                                  ] as const
                                ).map((opt) => (
                                  <button
                                    key={opt.label}
                                    type="button"
                                    onClick={() => {
                                      scheduleHideChat(activeServer.id, opt.mins);
                                      showToast('ok', `Scheduled chat mute/hide (${opt.label}). Use Hidden filter anytime to restore.`);
                                    }}
                                    className="px-2 py-1 rounded-md border border-slate-200 dark:border-[#243459] text-[10px] font-semibold hover:border-[#2E7BFF]"
                                  >
                                    {opt.label}
                                  </button>
                                ))}
                                {hiddenChatSchedule[activeServer.id] !== undefined && (
                                  <button
                                    type="button"
                                    onClick={() => scheduleHideChat(activeServer.id, null)}
                                    className="px-2 py-1 rounded-md bg-emerald-500/15 text-emerald-600 dark:text-emerald-300 text-[10px] font-bold"
                                  >
                                    Restore Now
                                  </button>
                                )}
                              </div>
                            </div>

                            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200/70 dark:border-[#1E2B4A]">
                              <span className="text-[11px] font-bold text-slate-600 dark:text-indigo-200">
                                6 Default Reactions: {customReactions.join(' ')}
                              </span>
                              <div className="flex items-center gap-1.5">
                                {onOpenThemeCustomizer && (
                                  <button
                                    type="button"
                                    onClick={onOpenThemeCustomizer}
                                    className="px-2 py-1 rounded-md border border-slate-200 dark:border-[#243459] text-[10px] font-semibold inline-flex items-center gap-1 hover:border-[#2E7BFF]"
                                  >
                                    <Palette className="w-3 h-3 text-[#2E7BFF]" />
                                    <span>Wallpaper</span>
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => setEditingReactions((v) => !v)}
                                  className="px-2 py-1 rounded-md bg-[#2E7BFF]/12 text-[#2E7BFF] text-[10px] font-bold"
                                >
                                  {editingReactions ? 'Done' : 'Customize 6'}
                                </button>
                              </div>
                            </div>

                            {editingReactions && (
                              <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5 pt-1">
                                {customReactions.map((currEmoji, slotIdx) => (
                                  <select
                                    key={slotIdx}
                                    value={currEmoji}
                                    onChange={(e) => updateCustomReactionSlot(slotIdx, e.target.value)}
                                    aria-label={`Reaction slot ${slotIdx + 1}`}
                                    className="h-8 rounded-lg border border-slate-200 dark:border-[#243459] bg-slate-50 dark:bg-[#090F1E] text-center text-sm"
                                  >
                                    {REACTION_CANDIDATES.map((em) => (
                                      <option key={em} value={em}>
                                        {em}
                                      </option>
                                    ))}
                                  </select>
                                ))}
                              </div>
                            )}
                          </div>

                          {canManageActiveGroup && (
                            <form
                              onSubmit={handleSaveGroupDetails}
                              className="rounded-xl border border-slate-200 dark:border-[#1E2B4A] bg-white dark:bg-[#0F1833] p-3 space-y-2.5"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <div className="text-[11px] font-bold text-slate-500 dark:text-[#94A6C9] flex items-center gap-1">
                                  <Edit3 className="w-3 h-3" /> Edit Group Details &amp; Icon
                                </div>
                                <div className="flex items-center gap-1.5">
                                  <input
                                    ref={groupAvatarInputRef}
                                    type="file"
                                    accept="image/png,image/jpeg,image/webp,image/gif"
                                    className="hidden"
                                    onChange={(e) => {
                                      const f = e.target.files?.[0];
                                      if (f) void handleUploadGroupAvatar(f);
                                      e.target.value = '';
                                    }}
                                  />
                                  <button
                                    type="button"
                                    disabled={uploadingGroupAvatar}
                                    onClick={() => groupAvatarInputRef.current?.click()}
                                    className="h-7 px-2.5 rounded-lg border border-indigo-400/35 bg-indigo-500/10 text-indigo-600 dark:text-indigo-200 text-[11px] font-semibold inline-flex items-center gap-1"
                                  >
                                    {uploadingGroupAvatar ? (
                                      <Loader2 className="w-3 h-3 animate-spin" />
                                    ) : (
                                      <Image className="w-3 h-3" />
                                    )}
                                    <span>{editGroupAvatarUrl ? 'Change Photo' : 'Upload Photo'}</span>
                                  </button>
                                  {editGroupAvatarUrl && (
                                    <button
                                      type="button"
                                      onClick={() => setEditGroupAvatarUrl('')}
                                      className="h-7 px-2 rounded-lg border border-slate-300 dark:border-[#243459] text-[10px] font-semibold"
                                    >
                                      Remove Photo
                                    </button>
                                  )}
                                </div>
                              </div>
                              <div className="flex flex-wrap items-center gap-1">
                                {SERVER_EMOJIS.map((em) => (
                                  <button
                                    key={em}
                                    type="button"
                                    onClick={() => setEditGroupEmoji(em)}
                                    className={`w-7 h-7 rounded-lg text-sm ${
                                      editGroupEmoji === em
                                        ? 'bg-[#2E7BFF]/20 ring-1 ring-[#2E7BFF]'
                                        : 'hover:bg-slate-100 dark:hover:bg-[#19264A]'
                                    }`}
                                  >
                                    {em}
                                  </button>
                                ))}
                              </div>
                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                <input
                                  type="text"
                                  value={editGroupName}
                                  onChange={(e) => setEditGroupName(e.target.value)}
                                  placeholder="Group name"
                                  className="h-8 px-2.5 rounded-lg border border-slate-200 dark:border-[#243459] bg-transparent text-xs"
                                />
                                <input
                                  type="text"
                                  value={editGroupDesc}
                                  onChange={(e) => setEditGroupDesc(e.target.value)}
                                  placeholder="Description"
                                  className="h-8 px-2.5 rounded-lg border border-slate-200 dark:border-[#243459] bg-transparent text-xs"
                                />
                              </div>
                              <button
                                type="submit"
                                disabled={savingGroupInfo}
                                className="h-8 px-3 rounded-lg bg-[#2E7BFF] text-white text-xs font-semibold"
                              >
                                {savingGroupInfo ? 'Saving…' : 'Save Group Info'}
                              </button>
                            </form>
                          )}

                          {/* Add Friends into Group */}
                          {canManageActiveGroup && cachedFriends.length > 0 && (
                            <div className="space-y-1.5">
                              <div className="text-[11px] font-bold text-slate-500 dark:text-[#94A6C9]">
                                Add Friends to Group
                              </div>
                              <div className="flex flex-wrap gap-1.5">
                                {cachedFriends
                                  .filter((f) => !serverMembers.some((m) => m.uid === f.uid))
                                  .slice(0, 8)
                                  .map((friend) => (
                                    <button
                                      key={friend.uid}
                                      type="button"
                                      onClick={() => void handleAddFriendToGroup(friend.uid)}
                                      className="h-7 px-2.5 rounded-lg border border-emerald-500/35 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 text-[11px] font-semibold inline-flex items-center gap-1"
                                    >
                                      <UserPlus className="w-3 h-3" />
                                      <span>{friend.displayName}</span>
                                    </button>
                                  ))}
                              </div>
                            </div>
                          )}

                          {/* Member List with Admin / Remove / Block / Report */}
                          <div className="space-y-1.5">
                            {serverMembers.map((member) => {
                              const isOnline = serverOnlineMembers.some((o) => o.uid === member.uid);
                              const isSelf = member.uid === currentUid;
                              return (
                                <div
                                  key={member.uid}
                                  className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#0F1833] border border-slate-200/80 dark:border-[#1E2B4A] text-xs"
                                >
                                  <div className="flex items-center gap-2 min-w-0">
                                    <span
                                      className={`w-2 h-2 rounded-full shrink-0 ${
                                        isOnline ? 'bg-emerald-500' : 'bg-slate-400'
                                      }`}
                                    />
                                    <span className="font-semibold truncate">
                                      {member.displayName}
                                      {isSelf ? ' (You)' : ''}
                                    </span>
                                    {member.role !== 'member' && (
                                      <span className="px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-600 dark:text-amber-300 text-[10px] font-bold uppercase inline-flex items-center gap-0.5">
                                        <Crown className="w-2.5 h-2.5" /> {member.role}
                                      </span>
                                    )}
                                  </div>
                                  {!isSelf && (
                                    <div className="flex items-center gap-1 shrink-0">
                                      {canManageActiveGroup && member.role !== 'owner' && (
                                        <>
                                          <button
                                            type="button"
                                            onClick={() =>
                                              void handleToggleMemberAdmin(member.uid, member.role)
                                            }
                                            className="px-2 py-0.5 rounded border border-indigo-400/30 text-[10px] font-semibold hover:bg-indigo-500/10"
                                          >
                                            {member.role === 'admin' ? 'Demote' : 'Make Admin'}
                                          </button>
                                          <button
                                            type="button"
                                            onClick={() => void handleRemoveOrLeaveMember(member.uid)}
                                            className="px-2 py-0.5 rounded border border-red-500/30 text-red-500 text-[10px] font-semibold hover:bg-red-500/10"
                                          >
                                            Remove
                                          </button>
                                        </>
                                      )}
                                      <button
                                        type="button"
                                        onClick={() =>
                                          void handleBlockTargetUser(member.uid, member.displayName)
                                        }
                                        className="px-1.5 py-0.5 rounded border border-red-500/30 text-red-500 text-[10px] font-semibold inline-flex items-center gap-0.5 hover:bg-red-500/10"
                                        title="Block user"
                                      >
                                        <Ban className="w-2.5 h-2.5" /> Block
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() =>
                                          void handleReportTarget({
                                            targetUid: member.uid,
                                            label: member.displayName,
                                          })
                                        }
                                        className="px-1.5 py-0.5 rounded border border-amber-500/30 text-amber-600 dark:text-amber-300 text-[10px] font-semibold inline-flex items-center gap-0.5 hover:bg-amber-500/10"
                                        title="Report abuse"
                                      >
                                        <Flag className="w-2.5 h-2.5" /> Report
                                      </button>
                                    </div>
                                  )}
                                </div>
                              );
                            })}
                          </div>

                          {!activeServer.isDirectMessage && currentUid && (
                            <button
                              type="button"
                              onClick={() => void handleRemoveOrLeaveMember(currentUid)}
                              className="h-8 px-3 rounded-lg border border-red-500/40 text-red-600 dark:text-red-300 hover:bg-red-500/10 text-xs font-semibold inline-flex items-center gap-1.5"
                            >
                              <LogOut className="w-3.5 h-3.5" />
                              <span>Leave Group</span>
                            </button>
                          )}
                        </div>
                      )}

                      {/* Active Live Voice & Video Call Stage */}
                      {inCall && (
                        <div className="shrink-0 mx-3 mt-2.5 rounded-2xl border border-violet-500/35 bg-slate-950 text-white p-3 space-y-2.5">
                          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                            <span className="font-bold text-emerald-400 inline-flex flex-wrap items-center gap-1.5">
                              <span
                                className={`w-2 h-2 rounded-full ${
                                  callConnectionState === 'failed'
                                    ? 'bg-red-500'
                                    : callConnectionState === 'reconnecting'
                                    ? 'bg-amber-400 animate-pulse'
                                    : 'bg-emerald-400 animate-pulse'
                                }`}
                              />
                              <span>
                                WebRTC Call ({callConnectionState === 'idle' ? 'ready' : callConnectionState}) ·{' '}
                                {String(Math.floor(callDurationSec / 60)).padStart(2, '0')}:
                                {String(callDurationSec % 60).padStart(2, '0')} ·{' '}
                                {Math.max(1, callParticipants.length)} in room ·{' '}
                                {turnConfigured ? 'STUN + TURN' : 'Free STUN (Zero-Cost)'}
                              </span>
                              <span
                                className={`px-1.5 py-0.5 rounded text-[10px] font-bold inline-flex items-center gap-1 ${
                                  callQuality === 'good'
                                    ? 'bg-emerald-500/20 text-emerald-300'
                                    : callQuality === 'fair'
                                    ? 'bg-amber-500/20 text-amber-300'
                                    : callQuality === 'poor'
                                    ? 'bg-red-500/20 text-red-300'
                                    : 'bg-slate-800 text-slate-300'
                                }`}
                              >
                                <Signal className="w-2.5 h-2.5" />
                                {callQuality === 'measuring'
                                  ? 'P2P'
                                  : `${callQuality.toUpperCase()}${callRttMs !== null ? ` (${callRttMs}ms)` : ''}`}
                              </span>
                            </span>
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={toggleCallAudio}
                                className={`h-8 px-2.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1 ${
                                  callAudioOn ? 'bg-slate-800 text-white' : 'bg-red-600 text-white'
                                }`}
                              >
                                {callAudioOn ? <Mic className="w-3.5 h-3.5" /> : <MicOff className="w-3.5 h-3.5" />}
                                <span>{callAudioOn ? 'Mic On' : 'Muted'}</span>
                              </button>
                              <button
                                type="button"
                                onClick={toggleCallVideo}
                                className={`h-8 px-2.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1 ${
                                  callVideoOn ? 'bg-slate-800 text-white' : 'bg-slate-700 text-slate-300'
                                }`}
                              >
                                {callVideoOn ? <Camera className="w-3.5 h-3.5" /> : <CameraOff className="w-3.5 h-3.5" />}
                                <span>{callVideoOn ? 'Cam On' : 'Cam Off'}</span>
                              </button>
                              <button
                                type="button"
                                onClick={leaveCall}
                                className="h-8 px-3 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-bold inline-flex items-center gap-1"
                              >
                                <PhoneOff className="w-3.5 h-3.5" />
                                <span>Leave</span>
                              </button>
                            </div>
                          </div>
                          {callFailureMessage && (
                            <div className="rounded-xl border border-amber-500/40 bg-amber-500/15 px-3 py-2 text-[11px] text-amber-200 flex items-start gap-2">
                              <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                              <span>{callFailureMessage}</span>
                            </div>
                          )}
                          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                            <div className="relative rounded-xl overflow-hidden bg-slate-900 border border-slate-800 aspect-video flex items-center justify-center">
                              <video
                                ref={localVideoRef}
                                autoPlay
                                muted
                                playsInline
                                className={`w-full h-full object-cover ${callVideoOn ? '' : 'hidden'}`}
                              />
                              {!callVideoOn && (
                                <div className="text-xs font-semibold text-slate-400">
                                  {currentDisplayName} (Audio Only)
                                </div>
                              )}
                              <span className="absolute bottom-1.5 left-2 px-2 py-0.5 rounded bg-black/60 text-[10px] font-semibold">
                                You
                              </span>
                            </div>
                            {remoteStreams.map((peer) => (
                              <div
                                key={peer.uid}
                                className="relative rounded-xl overflow-hidden bg-slate-900 border border-slate-800 aspect-video flex items-center justify-center"
                              >
                                <video
                                  autoPlay
                                  playsInline
                                  ref={(el) => {
                                    if (el && el.srcObject !== peer.stream) {
                                      el.srcObject = peer.stream;
                                    }
                                  }}
                                  className="w-full h-full object-cover"
                                />
                                <span className="absolute bottom-1.5 left-2 px-2 py-0.5 rounded bg-black/60 text-[10px] font-semibold">
                                  {peer.displayName}
                                </span>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      <div
                        className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden apex-scroll p-3 sm:p-4 space-y-3"
                        style={chatWallpaperStyle}
                      >
                        {/* Translate Language Selector Bar */}
                        <div className="flex items-center justify-end gap-2 text-[11px] text-slate-500 dark:text-indigo-200/75">
                          <Languages className="w-3.5 h-3.5 text-[#6D4AFF]" />
                          <span>Translate messages to:</span>
                          <select
                            value={translateTargetLang}
                            onChange={(e) => setTranslateTargetLang(e.target.value)}
                            className="px-2 py-1 rounded-lg bg-slate-100 dark:bg-[#111936] border border-indigo-400/25 text-[11px] font-semibold focus:outline-none"
                          >
                            {['English', 'Hindi', 'Spanish', 'French', 'German', 'Japanese', 'Arabic', 'Portuguese'].map((l) => (
                              <option key={l} value={l}>{l}</option>
                            ))}
                          </select>
                        </div>

                        {serverMessages
                          .filter((m) => {
                            const q = chatSearchQuery.trim().toLowerCase();
                            if (!q) return true;
                            return (
                              (m.content || '').toLowerCase().includes(q) ||
                              (m.senderName || '').toLowerCase().includes(q) ||
                              (m.mediaName || '').toLowerCase().includes(q)
                            );
                          })
                          .map((msg) => {
                          const isMine = msg.senderUid === currentUid;
                          const isAi = msg.senderKind === 'ai';
                          const isSys = msg.senderKind === 'system';
                          const stickerObj = parseStickerPayload(msg.stickerPayload);
                          const reactionEntries = Object.entries(msg.reactionsJson || {}).filter(
                            ([, uids]) => Array.isArray(uids) && uids.length > 0
                          );
                          const translated = translatedMap[msg.id];
                          const msgTimeMs = new Date(msg.createdAt).getTime();
                          const seenByOther =
                            isMine &&
                            Object.entries(serverReadReceipts).some(
                              ([uid, ts]) => uid !== currentUid && ts >= msgTimeMs
                            );

                          if (isSys) {
                            return (
                              <div
                                key={msg.id}
                                className="text-center text-[11px] text-slate-500 dark:text-indigo-200/70 py-1"
                              >
                                {msg.content}
                              </div>
                            );
                          }
                          return (
                            <motion.div
                              key={msg.id}
                              initial={{ opacity: 0, y: 12 }}
                              animate={{ opacity: 1, y: 0 }}
                              transition={{ duration: 0.22 }}
                              className={`flex flex-col group ${isMine ? 'items-end' : 'items-start'}`}
                            >
                              <div className="text-[11px] text-slate-500 dark:text-indigo-200/75 mb-0.5 px-1 flex items-center gap-1.5 flex-wrap">
                                {isAi && <Sparkles className="w-3 h-3 text-[#6D4AFF]" />}
                                <span className="font-bold">{msg.senderName}</span>
                                {msg.senderUsername && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setServerMsgInput((prev) =>
                                        `${prev}${prev && !prev.endsWith(' ') ? ' ' : ''}@${msg.senderUsername} `
                                      )
                                    }
                                    className="text-indigo-500 dark:text-indigo-300 font-semibold hover:underline"
                                    title={`Mention @${msg.senderUsername}`}
                                  >
                                    @{msg.senderUsername}
                                  </button>
                                )}
                                <span>· {new Date(msg.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                                {isMine && (
                                  <span
                                    className={`inline-flex items-center ${
                                      seenByOther
                                        ? 'text-[#2E7BFF] dark:text-sky-400'
                                        : 'text-slate-400 dark:text-slate-500'
                                    }`}
                                    title={seenByOther ? 'Seen' : 'Delivered'}
                                  >
                                    {seenByOther ? (
                                      <CheckCheck className="w-3.5 h-3.5" />
                                    ) : (
                                      <Check className="w-3 h-3" />
                                    )}
                                  </span>
                                )}
                              </div>

                              {/* Reply-to quote preview */}
                              {msg.replyToPreview && (
                                <div className="mb-1 px-2.5 py-1 rounded-lg bg-indigo-500/10 border-l-2 border-[#6D4AFF] text-[11px] text-slate-600 dark:text-indigo-200/80 max-w-[80%] truncate">
                                  ↩ {msg.replyToPreview}
                                </div>
                              )}

                              {stickerObj ? (
                                <StickerCardRenderer payload={stickerObj} />
                              ) : (
                                <div
                                  className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-xs sm:text-sm leading-relaxed whitespace-pre-wrap space-y-2 ${
                                    isAi
                                      ? 'bg-gradient-to-br from-[#2E7BFF]/15 via-[#6D4AFF]/15 to-[#9333EA]/15 border border-indigo-400/35 text-slate-900 dark:text-[#EBF2FF]'
                                      : isMine
                                      ? 'bg-gradient-to-r from-[#2E7BFF] via-[#6D4AFF] to-[#9333EA] text-white shadow-[0_6px_22px_rgba(109,74,255,0.3)]'
                                      : 'bg-slate-100 dark:bg-[#131F3E] text-slate-900 dark:text-[#E8EEF9] border border-indigo-400/15'
                                  }`}
                                >
                                  {msg.mediaUrl && msg.mediaType === 'image' && (
                                    <img
                                      src={msg.mediaUrl}
                                      alt={msg.mediaName || 'Shared image'}
                                      referrerPolicy="no-referrer"
                                      className="rounded-xl max-h-64 w-auto object-cover"
                                    />
                                  )}
                                  {msg.mediaUrl && msg.mediaType === 'video' && (
                                    <video
                                      src={msg.mediaUrl}
                                      controls
                                      className="rounded-xl max-h-64 w-full bg-black"
                                    />
                                  )}
                                  {msg.mediaUrl && msg.mediaType === 'audio' && (
                                    <audio src={msg.mediaUrl} controls className="w-full max-w-xs" />
                                  )}
                                  {msg.mediaUrl && msg.mediaType === 'file' && (
                                    <a
                                      href={msg.mediaUrl}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="inline-flex items-center gap-1.5 underline font-semibold text-xs"
                                    >
                                      <Paperclip className="w-3.5 h-3.5" />
                                      <span>{msg.mediaName || 'Download shared file'}</span>
                                    </a>
                                  )}
                                  {msg.content && (
                                    <div>{renderMessageContentWithMentions(msg.content, isMine)}</div>
                                  )}
                                  {translated && (
                                    <div className="pt-1.5 mt-1.5 border-t border-white/20 text-[11px] opacity-95">
                                      <span className="font-bold uppercase tracking-wider text-[10px] block mb-0.5">
                                        Translated ({translated.lang}):
                                      </span>
                                      {translated.text}
                                    </div>
                                  )}
                                </div>
                              )}

                              {/* Active Reactions Pills */}
                              {reactionEntries.length > 0 && (
                                <div className="flex flex-wrap items-center gap-1 mt-1">
                                  {reactionEntries.map(([emoji, uids]) => {
                                    const reactedByMe = Boolean(currentUid && uids.includes(currentUid));
                                    return (
                                      <button
                                        key={emoji}
                                        type="button"
                                        onClick={() => void handleReactMessage(msg.id, emoji)}
                                        className={`px-2 py-0.5 rounded-full text-[11px] font-bold border transition ${
                                          reactedByMe
                                            ? 'bg-gradient-to-r from-[#2E7BFF]/25 to-[#9333EA]/25 border-[#6D4AFF] text-indigo-700 dark:text-white'
                                            : 'bg-slate-100 dark:bg-[#111936] border-slate-200 dark:border-indigo-400/20 text-slate-600 dark:text-indigo-200'
                                        }`}
                                      >
                                        {emoji} {uids.length}
                                      </button>
                                    );
                                  })}
                                </div>
                              )}

                              {/* WhatsApp/Instagram Per-Message Action Row */}
                              <div className="mt-1 flex flex-wrap items-center gap-1 opacity-80 group-hover:opacity-100 transition-opacity">
                                <div className="inline-flex items-center rounded-lg bg-slate-100/90 dark:bg-[#0F1733] border border-indigo-400/15 px-1 py-0.5 gap-0.5">
                                  {customReactions.map((em) => (
                                    <button
                                      key={em}
                                      type="button"
                                      onClick={() => void handleReactMessage(msg.id, em)}
                                      className="w-5 h-5 text-[11px] hover:scale-125 transition"
                                      title={`React ${em}`}
                                    >
                                      {em}
                                    </button>
                                  ))}
                                </div>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setReplyToMsg({
                                      id: msg.id,
                                      senderName: msg.senderName,
                                      preview: (msg.content || (stickerObj ? `[${stickerObj.label}]` : 'Media')).slice(0, 80),
                                    })
                                  }
                                  className="px-1.5 py-0.5 rounded-md text-[10px] font-semibold text-slate-500 dark:text-indigo-200/80 hover:bg-indigo-500/15 inline-flex items-center gap-0.5"
                                  title="Reply"
                                >
                                  <CornerUpLeft className="w-3 h-3" /> Reply
                                </button>
                                {msg.content && (
                                  <button
                                    type="button"
                                    disabled={translatingId === msg.id}
                                    onClick={() => void handleTranslateMessage(msg)}
                                    className="px-1.5 py-0.5 rounded-md text-[10px] font-semibold text-slate-500 dark:text-indigo-200/80 hover:bg-indigo-500/15 inline-flex items-center gap-0.5"
                                    title={`Translate to ${translateTargetLang}`}
                                  >
                                    {translatingId === msg.id ? (
                                      <Loader2 className="w-3 h-3 animate-spin" />
                                    ) : (
                                      <Languages className="w-3 h-3" />
                                    )}
                                    Translate
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => handleCopyMessageText(msg)}
                                  className="px-1.5 py-0.5 rounded-md text-[10px] font-semibold text-slate-500 dark:text-indigo-200/80 hover:bg-indigo-500/15 inline-flex items-center gap-0.5"
                                  title="Copy to clipboard"
                                >
                                  {copiedMsgId === msg.id ? (
                                    <Check className="w-3 h-3 text-emerald-400" />
                                  ) : (
                                    <Copy className="w-3 h-3" />
                                  )}
                                  {copiedMsgId === msg.id ? 'Copied' : 'Copy'}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => void handleShareMessage(msg)}
                                  className="px-1.5 py-0.5 rounded-md text-[10px] font-semibold text-slate-500 dark:text-indigo-200/80 hover:bg-indigo-500/15 inline-flex items-center gap-0.5"
                                  title="Share message"
                                >
                                  <Share2 className="w-3 h-3" /> Share
                                </button>
                                {(isMine || canManageActiveGroup) && (
                                  <button
                                    type="button"
                                    onClick={() => void handleDeleteMessage(msg.id)}
                                    className="px-1.5 py-0.5 rounded-md text-[10px] font-semibold text-red-500/80 hover:bg-red-500/10 inline-flex items-center gap-0.5"
                                    title="Delete message"
                                  >
                                    <Trash2 className="w-3 h-3" /> Delete
                                  </button>
                                )}
                                {!isMine && !isAi && msg.senderUid && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      void handleReportTarget({
                                        targetUid: msg.senderUid,
                                        messageId: msg.id,
                                        label: msg.senderName,
                                      })
                                    }
                                    className="px-1.5 py-0.5 rounded-md text-[10px] font-semibold text-amber-600/80 dark:text-amber-300/80 hover:bg-amber-500/10 inline-flex items-center gap-0.5"
                                    title="Report message"
                                  >
                                    <Flag className="w-3 h-3" /> Report
                                  </button>
                                )}
                              </div>
                            </motion.div>
                          );
                        })}
                        {/* Failed Message Inline Retry Cards */}
                        {failedMessages
                          .filter((f) => f.serverId === activeServerId)
                          .map((failed) => (
                            <div key={failed.tempId} className="flex flex-col items-end">
                              <div className="max-w-[85%] rounded-2xl px-3.5 py-2.5 text-xs bg-red-500/12 border border-red-500/40 text-red-700 dark:text-red-200 space-y-1.5">
                                <div className="font-semibold whitespace-pre-wrap">{failed.text}</div>
                                <div className="text-[11px] opacity-85 flex items-center gap-1">
                                  <AlertTriangle className="w-3 h-3 shrink-0" />
                                  <span>Failed to send: {failed.error}</span>
                                </div>
                                <div className="flex items-center gap-2 pt-0.5">
                                  <button
                                    type="button"
                                    onClick={() => void handleRetryFailedMessage(failed.tempId)}
                                    className="px-2.5 py-1 rounded-lg bg-red-600 hover:bg-red-700 text-white text-[11px] font-bold inline-flex items-center gap-1"
                                  >
                                    <RefreshCw className="w-3 h-3" />
                                    <span>Retry</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleDismissFailedMessage(failed.tempId)}
                                    className="px-2 py-1 rounded-lg border border-red-500/35 text-[11px] font-semibold"
                                  >
                                    Dismiss
                                  </button>
                                </div>
                              </div>
                            </div>
                          ))}
                        <div ref={messagesEndRef} />
                      </div>

                      {/* Reply-to preview + @mention autocomplete + Sticker/GIF popover + Composer */}
                      <div className="relative shrink-0 border-t border-indigo-400/20 bg-white/80 dark:bg-[#090F22]">
                        {replyToMsg && (
                          <div className="px-3.5 py-1.5 bg-indigo-500/10 border-b border-indigo-400/20 flex items-center justify-between gap-2 text-xs">
                            <span className="truncate text-indigo-700 dark:text-indigo-200">
                              Replying to <strong>{replyToMsg.senderName}</strong>: {replyToMsg.preview}
                            </span>
                            <button
                              type="button"
                              onClick={() => setReplyToMsg(null)}
                              className="p-0.5 rounded hover:bg-white/10"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        )}

                        {mentionSuggestions.length > 0 && (
                          <div className="absolute bottom-full left-3 mb-2 w-64 rounded-2xl border border-indigo-400/35 bg-[#0D142B] text-white shadow-2xl p-1.5 z-40">
                            <div className="px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-indigo-300">
                              Tag @Username
                            </div>
                            {mentionSuggestions.map((m) => (
                              <button
                                key={m.handle}
                                type="button"
                                onClick={() => insertMentionHandle(m.handle)}
                                className="w-full text-left px-2.5 py-1.5 rounded-xl hover:bg-gradient-to-r hover:from-[#2E7BFF]/30 hover:to-[#9333EA]/30 flex items-center justify-between gap-2 text-xs"
                              >
                                <span className="font-bold text-indigo-200">@{m.handle}</span>
                                <span className="text-[10px] text-slate-400 truncate">{m.label}</span>
                              </button>
                            ))}
                          </div>
                        )}

                        {stickerStudioOpen && (
                          <div className="absolute bottom-full left-2 sm:left-3 mb-2 z-50">
                            <StickerGifStudio
                              allowStickers
                              onInsertText={(txt) => setServerMsgInput((prev) => `${prev}${txt}`)}
                              onSendSticker={(payload) => void handleSendStickerOrGif(payload)}
                              onClose={() => setStickerStudioOpen(false)}
                            />
                          </div>
                        )}

                        <form
                          onSubmit={handleSendServerMessage}
                          className="p-2 sm:p-3 flex items-center gap-1 sm:gap-2 overflow-x-hidden"
                        >
                          <input
                            ref={serverMediaInputRef}
                            type="file"
                            className="hidden"
                            onChange={(e) => {
                              const f = e.target.files?.[0];
                              e.target.value = '';
                              if (f) void handleUploadServerMedia(f);
                            }}
                          />
                          <button
                            type="button"
                            disabled={uploadingServerMedia}
                            onClick={() => serverMediaInputRef.current?.click()}
                            className="w-8 h-8 sm:w-10 sm:h-10 rounded-xl border border-indigo-400/25 hover:border-[#6D4AFF] flex items-center justify-center text-slate-500 dark:text-indigo-200 shrink-0"
                            title="Send Video, Photo, Audio, or File"
                            aria-label="Attach file"
                          >
                            {uploadingServerMedia ? (
                              <Loader2 className="w-4 h-4 animate-spin text-[#6D4AFF]" />
                            ) : (
                              <Paperclip className="w-4 h-4" />
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => setChatCameraOpen(true)}
                            className="w-8 h-8 sm:w-10 sm:h-10 rounded-xl border border-indigo-400/30 bg-indigo-500/10 text-indigo-600 dark:text-indigo-200 hover:bg-gradient-to-r hover:from-[#2E7BFF] hover:to-[#9333EA] hover:text-white flex items-center justify-center shrink-0 transition"
                            title="Click a live photo with Camera Snap"
                            aria-label="Camera Snap"
                          >
                            <Camera className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setStickerStudioOpen((v) => !v)}
                            className={`w-8 h-8 sm:w-10 sm:h-10 rounded-xl border flex items-center justify-center shrink-0 transition ${
                              stickerStudioOpen
                                ? 'bg-gradient-to-r from-[#2E7BFF] to-[#9333EA] text-white border-transparent'
                                : 'border-indigo-400/25 text-slate-500 dark:text-indigo-200 hover:border-[#6D4AFF]'
                            }`}
                            title="Emojis, Slang, Animated GIFs & Custom Sticker Maker"
                            aria-label="Emoji and stickers"
                          >
                            <Smile className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setServerMsgInput((prev) =>
                                prev.includes('@apex') ? prev : `@apex ${prev}`.trimStart()
                              )
                            }
                            className="h-8 w-8 sm:w-auto sm:h-10 sm:px-2.5 rounded-xl border border-indigo-500/35 bg-indigo-500/12 text-indigo-600 dark:text-indigo-200 text-[11px] font-bold inline-flex items-center justify-center gap-1 shrink-0"
                            title="Tag @apex to invite ApexNova AI"
                            aria-label="Tag @apex AI"
                          >
                            <Sparkles className="w-3.5 h-3.5" />
                            <span className="hidden md:inline">@apex</span>
                          </button>
                          <input
                            type="text"
                            value={serverMsgInput}
                            onChange={(e) => setServerMsgInput(e.target.value)}
                            placeholder={`Message ${activeServer.name}…`}
                            className="flex-1 min-w-0 h-9 sm:h-10 px-3 rounded-xl border border-indigo-400/25 bg-slate-50 dark:bg-[#0E162E] text-sm focus:outline-none focus:border-[#6D4AFF]"
                          />
                          <button
                            type="submit"
                            disabled={!serverMsgInput.trim() || sendingServerMsg}
                            className="h-9 w-9 sm:w-auto sm:h-10 sm:px-4 rounded-xl bg-gradient-to-r from-[#2E7BFF] via-[#6D4AFF] to-[#9333EA] hover:brightness-110 disabled:opacity-50 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 shadow shrink-0"
                            aria-label="Send message"
                          >
                            {sendingServerMsg ? (
                              <Loader2 className="w-4 h-4 animate-spin" />
                            ) : (
                              <Send className="w-4 h-4" />
                            )}
                            <span className="hidden sm:inline">Send</span>
                          </button>
                        </form>
                      </div>

                      <CameraSnapModal
                        open={chatCameraOpen}
                        onClose={() => setChatCameraOpen(false)}
                        onCapture={(snap) => void handleCameraChatSnap(snap)}
                        title={`Snap Photo to ${activeServer.name}`}
                        submitLabel="Send Photo"
                      />
                    </>
                  ) : (
                    <div className="flex-1 flex flex-col items-center justify-center p-8 text-center text-xs text-slate-500 dark:text-[#8E9FBE]">
                      Select or create an invite-only server on the left to start chatting live.
                    </div>
                  )}
                </div>
              </>
            )}
          </div>
        )}

        {/* TAB 2: OWNER-ONLY LIVE ANNOUNCEMENTS */}
        {tab === 'announcements' && (
          <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
            {/* Super-Persuasive Copy-Paste Launch Announcement Card */}
            <div className="rounded-2xl border border-fuchsia-500/35 bg-gradient-to-br from-blue-600/10 via-violet-600/10 to-fuchsia-600/10 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="text-xs font-extrabold uppercase tracking-wider text-fuchsia-600 dark:text-fuchsia-300">
                    Ready-to-Post Persuasive Launch Announcement
                  </div>
                  <p className="text-xs text-slate-600 dark:text-[#9AA9C6] mt-0.5">
                    Copy &amp; paste anywhere (WhatsApp, Discord, Instagram, YouTube) to share ApexNova AI with friends!
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={async () => {
                      await navigator.clipboard.writeText(
                        `${PERSUASIVE_LAUNCH_ANNOUNCEMENT_TITLE}\n\n${PERSUASIVE_LAUNCH_ANNOUNCEMENT_BODY}`
                      );
                      playUiSound('copy');
                      setCopiedLaunchPitch(true);
                      window.setTimeout(() => setCopiedLaunchPitch(false), 2200);
                    }}
                    className="h-9 px-3.5 rounded-xl bg-gradient-to-r from-blue-600 to-fuchsia-600 hover:brightness-110 text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-sm"
                  >
                    {copiedLaunchPitch ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copiedLaunchPitch ? 'Copied Pitch!' : 'Copy Launch Message'}</span>
                  </button>
                  {isOwnerAdmin && (
                    <button
                      type="button"
                      onClick={() => {
                        setAnnTitle(PERSUASIVE_LAUNCH_ANNOUNCEMENT_TITLE);
                        setAnnBody(PERSUASIVE_LAUNCH_ANNOUNCEMENT_BODY);
                        setAnnTag('Release');
                        setAnnPinned(true);
                        playUiSound('click');
                        showToast('ok', 'Loaded persuasive launch announcement into Broadcast form — click Broadcast Now!');
                      }}
                      className="h-9 px-3.5 rounded-xl border border-blue-500/40 bg-blue-500/15 text-blue-700 dark:text-sky-300 text-xs font-bold inline-flex items-center gap-1.5"
                    >
                      <Megaphone className="w-3.5 h-3.5" />
                      <span>Use in Broadcast</span>
                    </button>
                  )}
                </div>
              </div>
              <pre className="rounded-xl border border-slate-200/80 dark:border-[#1E2B4A] bg-white/85 dark:bg-[#081022]/90 p-3 text-xs text-slate-700 dark:text-[#D5E1F6] whitespace-pre-wrap font-sans max-h-44 overflow-y-auto leading-relaxed">
                {`${PERSUASIVE_LAUNCH_ANNOUNCEMENT_TITLE}\n\n${PERSUASIVE_LAUNCH_ANNOUNCEMENT_BODY}`}
              </pre>
            </div>

            {isOwnerAdmin && (
              <form
                onSubmit={handlePublishAnnouncement}
                className="rounded-2xl border border-[#2E7BFF]/35 bg-[#2E7BFF]/5 p-4 space-y-3"
              >
                <div className="flex items-center justify-between">
                  <div className="text-sm font-bold flex items-center gap-2">
                    <Megaphone className="w-4 h-4 text-[#2E7BFF]" />
                    <span>Founder Broadcast Channel (Owner Only)</span>
                  </div>
                  <span className="text-[11px] text-slate-500 dark:text-[#8E9FBE]">
                    Delivered live to all online users
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <input
                    type="text"
                    required
                    value={annTitle}
                    onChange={(e) => setAnnTitle(e.target.value)}
                    placeholder="Announcement headline…"
                    className="sm:col-span-2 h-10 px-3.5 rounded-xl border border-slate-200 dark:border-[#1E2B4A] bg-white dark:bg-[#0E162B] text-sm focus:outline-none focus:border-[#2E7BFF]"
                  />
                  <select
                    value={annTag}
                    onChange={(e) =>
                      setAnnTag(e.target.value as 'Update' | 'Release' | 'Event' | 'Maintenance')
                    }
                    className="h-10 px-3 rounded-xl border border-slate-200 dark:border-[#1E2B4A] bg-white dark:bg-[#0E162B] text-xs font-semibold"
                  >
                    <option value="Update">Update</option>
                    <option value="Release">Release</option>
                    <option value="Event">Event</option>
                    <option value="Maintenance">Maintenance</option>
                  </select>
                </div>
                <textarea
                  required
                  rows={3}
                  value={annBody}
                  onChange={(e) => setAnnBody(e.target.value)}
                  placeholder="Share new features, events, or platform news with everyone…"
                  className="w-full p-3 rounded-xl border border-slate-200 dark:border-[#1E2B4A] bg-white dark:bg-[#0E162B] text-sm focus:outline-none focus:border-[#2E7BFF]"
                />
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="inline-flex items-center gap-2 text-xs font-medium cursor-pointer">
                    <input
                      type="checkbox"
                      checked={annPinned}
                      onChange={(e) => setAnnPinned(e.target.checked)}
                      className="w-4 h-4 accent-[#2E7BFF]"
                    />
                    <span>Pin to top</span>
                  </label>
                  <button
                    type="submit"
                    disabled={annBusy}
                    className="h-10 px-5 rounded-xl bg-[#2E7BFF] hover:bg-[#1E6BFF] disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center gap-2"
                  >
                    {annBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Megaphone className="w-4 h-4" />}
                    <span>Broadcast Now</span>
                  </button>
                </div>
              </form>
            )}

            {annLoading ? (
              <div className="py-12 flex justify-center">
                <Loader2 className="w-6 h-6 animate-spin text-[#2E7BFF]" />
              </div>
            ) : announcementsList.length === 0 ? (
              <div className="rounded-2xl border border-slate-200 dark:border-[#1C2742] p-10 text-center space-y-2">
                <Megaphone className="w-8 h-8 mx-auto text-slate-400" />
                <div className="text-sm font-semibold">No announcements posted yet</div>
                <p className="text-xs text-slate-500 dark:text-[#8E9FBE]">
                  Official ApexNova AI updates and release announcements appear here live.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {announcementsList.map((ann) => (
                  <div
                    key={ann.id}
                    className="rounded-2xl border border-slate-200 dark:border-[#1C2742] bg-slate-50/70 dark:bg-[#0E162B] p-4 space-y-2"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          {ann.pinned && (
                            <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-amber-600 dark:text-amber-400">
                              <Pin className="w-3 h-3" />
                              Pinned
                            </span>
                          )}
                          <span className="text-[11px] font-semibold px-2 py-0.5 rounded-md bg-[#2E7BFF]/15 text-[#1D64E8] dark:text-[#7EB0FF]">
                            {ann.tag}
                          </span>
                          <span className="text-[11px] text-slate-500 dark:text-[#8E9FBE]">
                            {new Date(ann.createdAt).toLocaleString()}
                          </span>
                        </div>
                        <h3 className="text-sm sm:text-base font-bold mt-1">{ann.title}</h3>
                      </div>
                      {isOwnerAdmin && idToken && (
                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              await removeAnnouncement(idToken, ann.id);
                              setAnnouncementsList((prev) => prev.filter((a) => a.id !== ann.id));
                            } catch (err) {
                              showToast('err', err instanceof Error ? err.message : 'Delete failed.');
                            }
                          }}
                          className="p-2 rounded-lg text-slate-400 hover:text-red-500 hover:bg-slate-200/70 dark:hover:bg-[#192544]"
                          aria-label="Delete announcement"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                    <p className="text-xs sm:text-sm text-slate-700 dark:text-[#D9E3F5] leading-relaxed whitespace-pre-wrap">
                      {ann.body}
                    </p>
                    <div className="text-[11px] text-slate-500 dark:text-[#7E90B0]">
                      Posted by ApexNova AI Team · Official Updates
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* TAB 3: PUBLIC SHARED CHATS & PROMPTS SHOWCASE */}
        {tab === 'showcase' && (
          <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[220px]">
                <div className="relative flex-1 min-w-[180px]">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={showcaseSearch}
                    onChange={(e) => setShowcaseSearch(e.target.value)}
                    placeholder="Search community prompts & shared chats…"
                    className="w-full h-10 pl-9 pr-3 rounded-xl border border-slate-200 dark:border-[#1E2B4A] bg-slate-50 dark:bg-[#0E162B] text-xs sm:text-sm focus:outline-none focus:border-[#2E7BFF]"
                  />
                </div>
                <select
                  value={showcaseFilterKind}
                  onChange={(e) => setShowcaseFilterKind(e.target.value as 'all' | 'prompt' | 'chat')}
                  className="h-10 px-3 rounded-xl border border-slate-200 dark:border-[#1E2B4A] bg-slate-50 dark:bg-[#0E162B] text-xs font-semibold"
                >
                  <option value="all">All Types</option>
                  <option value="prompt">Prompts</option>
                  <option value="chat">Shared Chats</option>
                </select>
                <select
                  value={showcaseCategory}
                  onChange={(e) => setShowcaseCategory(e.target.value)}
                  className="h-10 px-3 rounded-xl border border-slate-200 dark:border-[#1E2B4A] bg-slate-50 dark:bg-[#0E162B] text-xs font-semibold"
                >
                  {SHOWCASE_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
              <button
                type="button"
                onClick={() => {
                  if (!idToken) return onRequireSignIn();
                  setShowPublishBox((v) => !v);
                }}
                className="h-10 px-4 rounded-xl bg-[#2E7BFF] hover:bg-[#1E6BFF] text-white text-xs font-semibold inline-flex items-center gap-1.5"
              >
                <Plus className="w-4 h-4" />
                <span>Share Chat / Prompt</span>
              </button>
            </div>

            {showPublishBox && (
              <form
                onSubmit={handlePublishShowcase}
                className="rounded-2xl border border-[#2E7BFF]/35 bg-[#2E7BFF]/5 p-4 space-y-3"
              >
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setPubKind('prompt')}
                    className={`px-3 h-8 rounded-lg text-xs font-semibold ${
                      pubKind === 'prompt' ? 'bg-[#2E7BFF] text-white' : 'bg-white dark:bg-[#0E162B] border border-slate-200 dark:border-[#1E2B4A]'
                    }`}
                  >
                    Share a Prompt
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setPubKind('chat');
                      if (currentConversation?.title && !pubTitle) {
                        setPubTitle(currentConversation.title);
                      }
                    }}
                    className={`px-3 h-8 rounded-lg text-xs font-semibold ${
                      pubKind === 'chat' ? 'bg-[#2E7BFF] text-white' : 'bg-white dark:bg-[#0E162B] border border-slate-200 dark:border-[#1E2B4A]'
                    }`}
                  >
                    Share Current Chat ({currentConversation?.messages.length || 0} msgs)
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <input
                    type="text"
                    required
                    value={pubTitle}
                    onChange={(e) => setPubTitle(e.target.value)}
                    placeholder="Catchy title…"
                    className="sm:col-span-2 h-10 px-3 rounded-xl border border-slate-200 dark:border-[#1E2B4A] bg-white dark:bg-[#0E162B] text-sm"
                  />
                  <select
                    value={pubCategory}
                    onChange={(e) => setPubCategory(e.target.value)}
                    className="h-10 px-3 rounded-xl border border-slate-200 dark:border-[#1E2B4A] bg-white dark:bg-[#0E162B] text-xs font-semibold"
                  >
                    {SHOWCASE_CATEGORIES.filter((c) => c !== 'All').map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>

                <input
                  type="text"
                  value={pubDesc}
                  onChange={(e) => setPubDesc(e.target.value)}
                  placeholder="Short description so others know when to use it…"
                  className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-[#1E2B4A] bg-white dark:bg-[#0E162B] text-sm"
                />

                {pubKind === 'prompt' ? (
                  <textarea
                    required
                    rows={3}
                    value={pubPromptText}
                    onChange={(e) => setPubPromptText(e.target.value)}
                    placeholder="Paste your best prompt template here…"
                    className="w-full p-3 rounded-xl border border-slate-200 dark:border-[#1E2B4A] bg-white dark:bg-[#0E162B] text-sm"
                  />
                ) : (
                  <div className="rounded-xl border border-slate-200 dark:border-[#1E2B4A] bg-white dark:bg-[#0E162B] p-3 text-xs text-slate-600 dark:text-[#9AA9C6]">
                    {currentConversation && currentConversation.messages.length > 0
                      ? `Will publish "${currentConversation.title}" (${currentConversation.messages.length} messages) publicly so other users can read and learn from it.`
                      : 'Open a chat with at least one message first to publish it here.'}
                  </div>
                )}

                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setShowPublishBox(false)}
                    className="h-9 px-4 rounded-xl border border-slate-300 dark:border-[#243459] text-xs font-semibold"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={
                      pubBusy ||
                      (pubKind === 'chat' && (!currentConversation || currentConversation.messages.length === 0))
                    }
                    className="h-9 px-4 rounded-xl bg-[#2E7BFF] disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center gap-1.5"
                  >
                    {pubBusy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    <span>Publish Publicly</span>
                  </button>
                </div>
              </form>
            )}

            {showcaseLoading ? (
              <div className="py-12 flex justify-center">
                <Loader2 className="w-6 h-6 animate-spin text-[#2E7BFF]" />
              </div>
            ) : showcaseItems.length === 0 ? (
              <div className="rounded-2xl border border-slate-200 dark:border-[#1C2742] p-10 text-center space-y-2">
                <Share2 className="w-8 h-8 mx-auto text-slate-400" />
                <div className="text-sm font-semibold">No shared chats or prompts yet</div>
                <p className="text-xs text-slate-500 dark:text-[#8E9FBE]">
                  Be the first to share a great prompt or conversation with the APEXNOVA community!
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {showcaseItems.map((item) => {
                  const likedByMe = Boolean(currentUid && item.likedByUids?.includes(currentUid));
                  const canDelete = Boolean(
                    currentUid && (item.authorUid === currentUid || isOwnerAdmin)
                  );
                  const isExpanded = expandedChatId === item.id;
                  return (
                    <div
                      key={item.id}
                      className="rounded-2xl border border-slate-200 dark:border-[#1C2742] bg-slate-50/70 dark:bg-[#0E162B] p-4 flex flex-col justify-between gap-3"
                    >
                      <div className="space-y-2">
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded bg-[#2E7BFF]/15 text-[#1D64E8] dark:text-[#7EB0FF]">
                              {item.kind === 'chat' ? 'Shared Chat' : 'Prompt'}
                            </span>
                            <span className="text-[11px] text-slate-500 dark:text-[#8E9FBE]">
                              {item.category}
                            </span>
                          </div>
                          {canDelete && idToken && (
                            <button
                              type="button"
                              onClick={async () => {
                                try {
                                  await removeSharedShowcase(idToken, item.id);
                                  setShowcaseItems((prev) => prev.filter((x) => x.id !== item.id));
                                } catch (err) {
                                  showToast('err', err instanceof Error ? err.message : 'Delete failed.');
                                }
                              }}
                              className="p-1 text-slate-400 hover:text-red-500"
                              aria-label="Delete shared item"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                        <h3 className="text-sm font-bold leading-snug">{item.title}</h3>
                        {item.description && (
                          <p className="text-xs text-slate-600 dark:text-[#9AA9C6]">{item.description}</p>
                        )}
                        {item.promptText && (
                          <div className="rounded-xl bg-white dark:bg-[#090F1E] border border-slate-200 dark:border-[#1C2742] p-2.5 text-xs font-mono text-slate-700 dark:text-[#D9E3F5] line-clamp-3">
                            {item.promptText}
                          </div>
                        )}
                        {item.kind === 'chat' && item.messagesJson && item.messagesJson.length > 0 && (
                          <div className="space-y-1.5">
                            <button
                              type="button"
                              onClick={() => setExpandedChatId(isExpanded ? null : item.id)}
                              className="text-xs font-semibold text-[#2E7BFF] hover:underline inline-flex items-center gap-1"
                            >
                              <MessageSquare className="w-3.5 h-3.5" />
                              <span>
                                {isExpanded
                                  ? 'Hide conversation'
                                  : `Read full chat (${item.messagesJson.length} messages)`}
                              </span>
                            </button>
                            {isExpanded && (
                              <div className="max-h-52 overflow-y-auto rounded-xl bg-white dark:bg-[#090F1E] border border-slate-200 dark:border-[#1C2742] p-3 space-y-2">
                                {item.messagesJson.map((m, i) => (
                                  <div key={i} className="text-xs">
                                    <span className="font-bold capitalize text-[#2E7BFF]">
                                      {m.role}:{' '}
                                    </span>
                                    <span className="whitespace-pre-wrap text-slate-700 dark:text-[#D9E3F5]">
                                      {m.content}
                                    </span>
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>
                        )}
                      </div>

                      <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-200/70 dark:border-[#1C2742]">
                        <span className="text-[11px] text-slate-500 dark:text-[#8E9FBE] truncate">
                          by {item.authorName}
                        </span>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={async () => {
                              if (!idToken) return onRequireSignIn();
                              try {
                                const res = await toggleLikeSharedShowcase(idToken, item.id);
                                setShowcaseItems((prev) =>
                                  prev.map((x) => (x.id === item.id ? res.item : x))
                                );
                              } catch (err) {
                                showToast('err', err instanceof Error ? err.message : 'Like failed.');
                              }
                            }}
                            className={`h-8 px-2.5 rounded-lg border text-xs font-semibold inline-flex items-center gap-1 tabular-nums ${
                              likedByMe
                                ? 'border-rose-500/40 bg-rose-500/10 text-rose-500'
                                : 'border-slate-200 dark:border-[#1E2B4A] text-slate-600 dark:text-[#9AA9C6]'
                            }`}
                          >
                            <Heart className={`w-3.5 h-3.5 ${likedByMe ? 'fill-rose-500' : ''}`} />
                            <span>{item.likesCount}</span>
                          </button>
                          {item.promptText && (
                            <button
                              type="button"
                              onClick={() => {
                                onUsePromptInChat(item.promptText!);
                                onClose();
                              }}
                              className="h-8 px-3 rounded-lg bg-[#2E7BFF] hover:bg-[#1E6BFF] text-white text-xs font-semibold"
                            >
                              Try in Chat
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* TAB 4: VERIFIED FREE REWARD PROGRAM */}
        {tab === 'rewards' && (
          <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-5">
            {!idToken ? (
              <div className="py-12 flex flex-col items-center text-center space-y-3">
                <Gift className="w-10 h-10 text-[#2E7BFF]" />
                <div className="text-base font-bold">Unlock Your Free 7-Day APEXNOVA Pro Pass + 500 Credits</div>
                <p className="text-xs text-slate-500 dark:text-[#8E9FBE] max-w-md">
                  Sign in so our server can genuinely verify your 2–3 invited friends online, your 5-star review, and your 20 minutes of active time.
                </p>
                <button
                  type="button"
                  onClick={onRequireSignIn}
                  className="px-5 h-10 rounded-xl bg-[#2E7BFF] text-white text-xs font-semibold"
                >
                  Sign In to Track Progress
                </button>
              </div>
            ) : rewardLoading && !rewardStatus ? (
              <div className="py-12 flex justify-center">
                <Loader2 className="w-6 h-6 animate-spin text-[#2E7BFF]" />
              </div>
            ) : rewardStatus ? (
              <>
                {/* Reward Banner */}
                <div className="rounded-2xl border border-[#2E7BFF]/35 bg-[#2E7BFF]/8 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="space-y-1">
                    <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#1D64E8] dark:text-[#7EB0FF]">
                      <Gift className="w-4 h-4" />
                      <span>Community Pioneer Free Reward</span>
                    </div>
                    <h3 className="text-base sm:text-lg font-bold">
                      7-Day APEXNOVA Pro Pass + 500 Bonus Credits
                    </h3>
                    <p className="text-xs text-slate-600 dark:text-[#9AA9C6]">
                      All 3 steps below are verified in real time by our server—zero shortcuts, 100% authentic community rewards.
                    </p>
                  </div>
                  <div className="shrink-0">
                    {rewardStatus.alreadyClaimed ? (
                      <div className="px-4 py-2.5 rounded-xl bg-emerald-500/15 border border-emerald-500/35 text-emerald-700 dark:text-emerald-300 text-xs font-bold inline-flex items-center gap-1.5">
                        <CheckCircle2 className="w-4 h-4" />
                        <span>Reward Claimed ({rewardStatus.bonusCredits} Credits)</span>
                      </div>
                    ) : (
                      <button
                        type="button"
                        disabled={!rewardStatus.eligibleToClaim || claimBusy}
                        onClick={handleClaimReward}
                        className="h-11 px-5 rounded-xl bg-[#2E7BFF] hover:bg-[#1E6BFF] disabled:opacity-45 text-white text-xs sm:text-sm font-bold inline-flex items-center gap-2"
                      >
                        {claimBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Gift className="w-4 h-4" />}
                        <span>Claim Free Reward</span>
                      </button>
                    )}
                  </div>
                </div>

                {/* 3 Verified Checklist Steps */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  {/* Step 1: 2-3 Friends Online */}
                  <div className="rounded-2xl border border-slate-200 dark:border-[#1C2742] bg-slate-50/70 dark:bg-[#0E162B] p-4 space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold flex items-center gap-1.5">
                        <Users className="w-4 h-4 text-[#2E7BFF]" />
                        1. Invite 2–3 Friends
                      </span>
                      {rewardStatus.hasEnoughFriends ? (
                        <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                      ) : (
                        <span className="text-xs font-bold tabular-nums text-slate-500">
                          {rewardStatus.verifiedFriendsCount}/{rewardStatus.minRequiredFriends}
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-[#8E9FBE]">
                      Share your unique invite link. Friends must sign in with distinct accounts and be active online ({rewardStatus.onlineNowFriendsCount} live right now).
                    </p>
                    <div className="flex items-center gap-1.5">
                      <code className="flex-1 truncate px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#090F1E] border border-slate-200 dark:border-[#1C2742] text-xs font-mono font-bold">
                        {rewardStatus.referralCode}
                      </code>
                      <button
                        type="button"
                        onClick={() => copyReferralLink(rewardStatus.referralCode)}
                        className="h-8 px-2.5 rounded-lg bg-[#2E7BFF] text-white text-xs font-semibold inline-flex items-center gap-1"
                      >
                        {copiedRefLink ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                        <span>{copiedRefLink ? 'Copied' : 'Link'}</span>
                      </button>
                    </div>
                    {rewardStatus.friends.length > 0 && (
                      <div className="space-y-1 pt-1">
                        {rewardStatus.friends.map((f) => (
                          <div
                            key={f.id}
                            className="flex items-center justify-between text-[11px] px-2 py-1 rounded bg-white/80 dark:bg-[#090F1E]"
                          >
                            <span className="truncate">{f.inviteeName}</span>
                            <span
                              className={`font-semibold shrink-0 ${
                                f.onlineNow
                                  ? 'text-emerald-500'
                                  : f.verifiedActive
                                  ? 'text-[#2E7BFF]'
                                  : 'text-slate-400'
                              }`}
                            >
                              {f.onlineNow ? 'Online Now' : f.verifiedActive ? 'Verified' : `${Math.floor(f.onlineSeconds / 60)}m`}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Step 2: 20 Minutes Verified Active Online Time */}
                  <div className="rounded-2xl border border-slate-200 dark:border-[#1C2742] bg-slate-50/70 dark:bg-[#0E162B] p-4 space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold flex items-center gap-1.5">
                        <Clock className="w-4 h-4 text-[#2E7BFF]" />
                        2. 20 Min Active Online
                      </span>
                      {rewardStatus.hasTwentyMinutesOnline ? (
                        <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                      ) : (
                        <span className="text-xs font-bold tabular-nums text-slate-500">
                          {onlinePct}%
                        </span>
                      )}
                    </div>
                    <div className="text-lg font-bold tabular-nums">
                      {onlineMinutes}m {onlineRemainderSec}s{' '}
                      <span className="text-xs font-normal text-slate-500 dark:text-[#8E9FBE]">
                        / 20m 0s
                      </span>
                    </div>
                    <div className="w-full h-2.5 rounded-full bg-slate-200 dark:bg-[#192544] overflow-hidden">
                      <div
                        className="h-full bg-[#2E7BFF] transition-all duration-300"
                        style={{ width: `${onlinePct}%` }}
                      />
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-[#8E9FBE]">
                      Tracked automatically via encrypted server heartbeats while you use ApexNova AI.
                    </p>
                  </div>

                  {/* Step 3: 5-Star Feedback */}
                  <div className="rounded-2xl border border-slate-200 dark:border-[#1C2742] bg-slate-50/70 dark:bg-[#0E162B] p-4 space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold flex items-center gap-1.5">
                        <Star className="w-4 h-4 text-amber-500" />
                        3. 5-Star Feedback
                      </span>
                      {rewardStatus.hasFiveStarFeedback && (
                        <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                      )}
                    </div>
                    <form onSubmit={handleSubmitFeedback} className="space-y-2">
                      <div className="flex items-center gap-1">
                        {[1, 2, 3, 4, 5].map((n) => (
                          <button
                            key={n}
                            type="button"
                            onClick={() => setFeedbackRating(n)}
                            className="p-1"
                            aria-label={`Rate ${n} stars`}
                          >
                            <Star
                              className={`w-5 h-5 ${
                                n <= feedbackRating
                                  ? 'fill-amber-400 text-amber-400'
                                  : 'text-slate-300 dark:text-slate-600'
                              }`}
                            />
                          </button>
                        ))}
                      </div>
                      <textarea
                        rows={2}
                        required
                        value={feedbackComment}
                        onChange={(e) => setFeedbackComment(e.target.value)}
                        placeholder="Tell us what you love about ApexNova AI…"
                        className="w-full p-2 rounded-lg border border-slate-200 dark:border-[#1E2B4A] bg-white dark:bg-[#090F1E] text-xs"
                      />
                      <button
                        type="submit"
                        disabled={feedbackBusy}
                        className="w-full h-8 rounded-lg bg-[#2E7BFF] text-white text-xs font-semibold"
                      >
                        {feedbackBusy ? 'Saving…' : 'Save Feedback'}
                      </button>
                    </form>
                  </div>
                </div>

                {/* Enter a Friend's Invite Code manually */}
                <form
                  onSubmit={handleApplyReferralCode}
                  className="rounded-xl border border-slate-200 dark:border-[#1C2742] p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                >
                  <div className="text-xs text-slate-600 dark:text-[#9AA9C6]">
                    Were you invited by a friend? Enter their referral code to credit them:
                  </div>
                  <div className="flex gap-1.5 shrink-0">
                    <input
                      type="text"
                      value={manualRefInput}
                      onChange={(e) => setManualRefInput(e.target.value.toUpperCase())}
                      placeholder="APX-XXXXXX"
                      className="h-9 px-3 rounded-lg border border-slate-200 dark:border-[#1E2B4A] bg-slate-50 dark:bg-[#0E162B] text-xs font-mono w-36"
                    />
                    <button
                      type="submit"
                      className="h-9 px-3.5 rounded-lg border border-slate-300 dark:border-[#243459] text-xs font-semibold hover:bg-slate-100 dark:hover:bg-[#141F3A]"
                    >
                      Apply
                    </button>
                  </div>
                </form>
              </>
            ) : null}
          </div>
        )}

        {/* TAB: CALL HISTORY */}
        {tab === 'calls' && (
          <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold">Voice &amp; Video Call History</h3>
                <p className="text-xs text-slate-500 dark:text-[#8E9FBE]">
                  Recent calls across your direct chats and group rooms ({turnConfigured ? 'STUN + TURN active' : 'STUN mode — configure TURN in Secrets for strict NAT/corporate networks'}).
                </p>
              </div>
              <button
                type="button"
                onClick={() => void loadCallHistory()}
                className="h-8 px-3 rounded-lg border border-slate-200 dark:border-[#243459] text-xs font-semibold hover:bg-slate-100 dark:hover:bg-[#141F3A]"
              >
                Refresh
              </button>
            </div>
            {!idToken ? (
              <div className="rounded-2xl border border-slate-200 dark:border-[#1C2742] p-6 text-center space-y-2">
                <PhoneCall className="w-8 h-8 text-[#2E7BFF] mx-auto" />
                <div className="text-sm font-bold">Sign in to view your call history</div>
                <button
                  type="button"
                  onClick={onRequireSignIn}
                  className="h-9 px-4 rounded-xl bg-[#2E7BFF] text-white text-xs font-semibold"
                >
                  Sign In
                </button>
              </div>
            ) : callHistoryLoading ? (
              <div className="flex items-center justify-center py-10 text-xs text-slate-500 gap-2">
                <Loader2 className="w-4 h-4 animate-spin" /> Loading call logs…
              </div>
            ) : callHistory.length === 0 ? (
              <div className="rounded-2xl border border-slate-200 dark:border-[#1C2742] p-8 text-center text-xs text-slate-500 dark:text-[#8E9FBE]">
                No calls recorded yet. Start a Voice or Video call from any Direct Chat or Group Room.
              </div>
            ) : (
              <div className="space-y-2">
                {callHistory.map((call) => (
                  <div
                    key={call.id}
                    className="rounded-xl border border-slate-200 dark:border-[#1C2742] bg-slate-50/70 dark:bg-[#0D152A] p-3 flex items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-9 h-9 rounded-xl bg-[#2E7BFF]/12 text-[#2E7BFF] flex items-center justify-center shrink-0">
                        {call.videoEnabled ? <Video className="w-4 h-4" /> : <Phone className="w-4 h-4" />}
                      </div>
                      <div className="min-w-0">
                        <div className="text-xs sm:text-sm font-bold truncate">
                          {call.serverName || 'Room Call'}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-[#8E9FBE]">
                          Started by {call.callerName} · {new Date(call.startedAt).toLocaleString()}
                          {call.durationSec > 0 ? ` · ${call.durationSec}s` : ''}
                        </div>
                      </div>
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase shrink-0 ${
                        call.status === 'completed' || call.status === 'active'
                          ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-300'
                          : call.status === 'declined' || call.status === 'missed'
                          ? 'bg-red-500/15 text-red-600 dark:text-red-300'
                          : 'bg-amber-500/15 text-amber-600 dark:text-amber-300'
                      }`}
                    >
                      {call.status}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* TAB: PRIVACY, NOTIFICATIONS & BLOCKED USERS */}
        {tab === 'privacy' && (
          <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
            {!idToken ? (
              <div className="rounded-2xl border border-slate-200 dark:border-[#1C2742] p-6 text-center space-y-2">
                <Shield className="w-8 h-8 text-[#6D4AFF] mx-auto" />
                <div className="text-sm font-bold">Sign in to manage communication privacy</div>
                <button
                  type="button"
                  onClick={onRequireSignIn}
                  className="h-9 px-4 rounded-xl bg-[#2E7BFF] text-white text-xs font-semibold"
                >
                  Sign In
                </button>
              </div>
            ) : commsPrefsLoading ? (
              <div className="flex items-center justify-center py-10 text-xs text-slate-500 gap-2">
                <Loader2 className="w-4 h-4 animate-spin" /> Loading privacy preferences…
              </div>
            ) : (
              <>
                <div className="rounded-2xl border border-slate-200 dark:border-[#1C2742] bg-slate-50/70 dark:bg-[#0D152A] p-4 space-y-3">
                  <div className="text-sm font-bold">Who can message or call you</div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    {(
                      [
                        { id: 'everyone', label: 'Everyone', desc: 'Any signed-in user can start a DM' },
                        { id: 'friends_only', label: 'Friends Only', desc: 'Only accepted friends can DM you' },
                        { id: 'nobody', label: 'Nobody', desc: 'Block all new direct message requests' },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => void handleUpdateCommsPref({ whoCanMessage: opt.id })}
                        className={`text-left p-3 rounded-xl border transition ${
                          commsPrefs.whoCanMessage === opt.id
                            ? 'border-[#2E7BFF] bg-[#2E7BFF]/12'
                            : 'border-slate-200 dark:border-[#1E2B4A] hover:border-[#2E7BFF]/50'
                        }`}
                      >
                        <div className="text-xs font-bold">{opt.label}</div>
                        <div className="text-[11px] text-slate-500 dark:text-[#8E9FBE] mt-0.5">
                          {opt.desc}
                        </div>
                      </button>
                    ))}
                  </div>
                </div>

                <div className="rounded-2xl border border-slate-200 dark:border-[#1C2742] bg-slate-50/70 dark:bg-[#0D152A] p-4 space-y-2.5">
                  <div className="text-sm font-bold">Presence &amp; Push Notifications</div>
                  {(
                    [
                      { key: 'showOnlineStatus', label: 'Show my live online status' },
                      { key: 'showLastActive', label: 'Show my last active timestamp' },
                      { key: 'notifyDms', label: 'Push alerts for Direct Messages' },
                      { key: 'notifyGroups', label: 'Push alerts for Group Messages' },
                      { key: 'notifyCalls', label: 'Push alerts for Incoming Voice/Video Calls' },
                      { key: 'notifyAiReplies', label: 'Push alerts when AI finishes long replies' },
                    ] as const
                  ).map((item) => (
                    <label
                      key={item.key}
                      className="flex items-center justify-between gap-3 py-1.5 text-xs cursor-pointer"
                    >
                      <span>{item.label}</span>
                      <input
                        type="checkbox"
                        checked={Boolean(commsPrefs[item.key])}
                        onChange={(e) =>
                          void handleUpdateCommsPref({ [item.key]: e.target.checked })
                        }
                        className="w-4 h-4 accent-[#2E7BFF]"
                      />
                    </label>
                  ))}
                </div>

                <div className="rounded-2xl border border-slate-200 dark:border-[#1C2742] bg-slate-50/70 dark:bg-[#0D152A] p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="text-sm font-bold">Browser Push Notifications &amp; Zero-Cost Infrastructure</div>
                      <div className="text-[11px] text-slate-500 dark:text-[#8E9FBE] mt-0.5">
                        Permission:{' '}
                        <span className="font-semibold uppercase">{notifPermission}</span> · Push:{' '}
                        <span className="font-semibold">
                          {pushSubscribed ? 'Active (VAPID Web Push)' : 'Click Enable to register'}
                        </span>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={pushBusy}
                        onClick={() => void handleRequestNotifications()}
                        className="h-8 px-3 rounded-lg bg-[#2E7BFF] hover:bg-[#1E6BFF] text-white text-xs font-semibold inline-flex items-center gap-1.5"
                      >
                        <Bell className="w-3.5 h-3.5" />
                        <span>{pushBusy ? 'Enabling…' : 'Enable Browser Push'}</span>
                      </button>
                      <button
                        type="button"
                        disabled={pushBusy}
                        onClick={() => void handleSendTestPush()}
                        className="h-8 px-3 rounded-lg border border-slate-300 dark:border-[#243459] text-xs font-semibold hover:bg-slate-100 dark:hover:bg-[#141F3A]"
                      >
                        Send Test Push
                      </button>
                    </div>
                  </div>
                  {notifPermission === 'denied' && (
                    <div className="rounded-xl border border-amber-500/35 bg-amber-500/10 p-2.5 text-[11px] text-amber-700 dark:text-amber-300">
                      Browser notifications are currently blocked. To re-enable them, open your browser’s site permissions (lock icon next to the URL) and switch Notifications to Allow.
                    </div>
                  )}
                  <div className="rounded-xl border border-indigo-400/20 bg-white/70 dark:bg-[#101933] p-3 text-[11px] text-slate-600 dark:text-[#9AA9C6] space-y-1">
                    <div>
                      <strong className="text-slate-800 dark:text-white">Zero-Cost Mode:</strong>{' '}
                      Voice &amp; video calls use free peer-to-peer WebRTC with public Google STUN servers ({turnConfigured ? 'plus your optional configured TURN relay' : 'no paid TURN relay enabled'}). Direct P2P calls work on most Wi-Fi/home networks; strict corporate or symmetric carrier NAT firewalls may require a TURN relay.
                    </div>
                    <div>
                      <strong className="text-slate-800 dark:text-white">Security &amp; Transport:</strong>{' '}
                      All messages and signaling travel over encrypted HTTPS/WSS (TLS) with Firebase Authentication and server-side membership checks. Messages are stored server-side for cross-device history and @apex AI features (not end-to-end encrypted).
                    </div>
                  </div>
                </div>

                <div className="rounded-2xl border border-slate-200 dark:border-[#1C2742] bg-slate-50/70 dark:bg-[#0D152A] p-4 space-y-2.5">
                  <div className="text-sm font-bold">Blocked Users ({blockedUids.length})</div>
                  {blockedUids.length === 0 ? (
                    <div className="text-xs text-slate-500 dark:text-[#8E9FBE]">
                      You have not blocked anyone. You can block users from any room’s Info panel.
                    </div>
                  ) : (
                    <div className="space-y-1.5">
                      {blockedUids.map((uid) => (
                        <div
                          key={uid}
                          className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-white dark:bg-[#101933] border border-slate-200 dark:border-[#1E2B4A] text-xs"
                        >
                          <span className="font-mono text-[11px] truncate">{uid}</span>
                          <button
                            type="button"
                            onClick={() => void handleUnblockTargetUser(uid)}
                            className="h-7 px-2.5 rounded-lg border border-emerald-500/40 text-emerald-600 dark:text-emerald-300 text-[11px] font-semibold"
                          >
                            Unblock
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </>
            )}
          </div>
        )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
