import type { Express, RequestHandler } from 'express';
import { requireAuth, type AuthenticatedRequest } from '../../src/middleware/auth.ts';
import {
  areUsersFriends,
  checkUsernameAvailability,
  claimVerifiedReward,
  createSocialStory,
  getOrSyncSocialProfile,
  getRewardStatusForUser,
  listFriendsAndRequests,
  listVisibleSocialStories,
  openOrCreateDirectMessageRoom,
  recordVerifiedPresenceHeartbeat,
  registerReferralInvite,
  removeFriendship,
  respondToFriendRequest,
  searchPeopleByUsernameOrName,
  sendFriendRequest,
  submitUserFeedback,
  toggleTrustedFriend,
  updateSocialProfile,
  upsertUserRecord,
} from '../../src/db/repository.ts';
import { getUserCommsPreferences, isBlockedEitherWay } from '../commsStore.ts';
import { verifyFirebaseBearerUser } from '../contactStore.ts';
import { getLiveOnlineUserIds, notifyUserEvent } from '../multiplayerHub.ts';
import { geminiProvider } from '../providers/registry.ts';

export function mountSocialRewardsRoutes(
  app: Express,
  deps: { socialLimiter: RequestHandler }
): void {
  const { socialLimiter } = deps;

  app.get('/api/social/profile', socialLimiter, requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const actor = req.user!;
      const profile = await getOrSyncSocialProfile({
        uid: actor.uid,
        email: actor.email,
        displayName: actor.displayName,
      });
      res.setHeader('Cache-Control', 'no-store');
      return res.json({ ok: true, profile });
    } catch (err) {
      return res.status(500).json({
        error: err instanceof Error ? err.message : 'Unable to load social profile.',
      });
    }
  });

  app.get('/api/social/username/check', socialLimiter, async (req, res) => {
    try {
      const raw = typeof req.query.username === 'string' ? req.query.username : '';
      let excludeUid: string | undefined;
      let userEmail: string | undefined;
      if (req.headers.authorization?.startsWith('Bearer ')) {
        const verified = await verifyFirebaseBearerUser(req.headers.authorization).catch(() => null);
        if (verified) {
          excludeUid = verified.uid;
          userEmail = verified.email;
        }
      }
      const result = await checkUsernameAvailability(raw, excludeUid, userEmail);
      return res.json({ ok: true, ...result });
    } catch (err) {
      return res.status(400).json({
        error: err instanceof Error ? err.message : 'Unable to check username.',
      });
    }
  });

  app.put('/api/social/profile', socialLimiter, requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const actor = req.user!;
      const profile = await updateSocialProfile({
        uid: actor.uid,
        email: actor.email,
        username: typeof req.body?.username === 'string' ? req.body.username : undefined,
        displayName: typeof req.body?.displayName === 'string' ? req.body.displayName : undefined,
        bio: typeof req.body?.bio === 'string' ? req.body.bio : undefined,
        statusNote: typeof req.body?.statusNote === 'string' ? req.body.statusNote : undefined,
      });
      return res.json({ ok: true, profile });
    } catch (err) {
      const status = (err as Error & { statusCode?: number })?.statusCode || 400;
      return res.status(status).json({
        error: err instanceof Error ? err.message : 'Could not update social profile.',
      });
    }
  });

  app.get('/api/social/search', socialLimiter, requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const actor = req.user!;
      const q = typeof req.query.q === 'string' ? req.query.q : '';
      const rawPeople = await searchPeopleByUsernameOrName({
        query: q,
        viewerUid: actor.uid,
        liveOnlineUids: getLiveOnlineUserIds(),
        limit: 24,
      });
      const people = rawPeople
        .filter((p) => !isBlockedEitherWay(actor.uid, p.uid))
        .map((p) => {
          const prefs = getUserCommsPreferences(p.uid);
          return {
            ...p,
            isOnline: prefs.showOnlineStatus ? p.isOnline : false,
            lastSeenAt: prefs.showLastActive ? p.lastSeenAt : null,
          };
        });
      return res.json({ ok: true, people });
    } catch (err) {
      return res.status(500).json({
        error: err instanceof Error ? err.message : 'Unable to search people.',
      });
    }
  });

  app.get('/api/social/friends', socialLimiter, requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const actor = req.user!;
      const data = await listFriendsAndRequests({
        uid: actor.uid,
        liveOnlineUids: getLiveOnlineUserIds(),
      });
      const sanitizeList = (list: Array<Record<string, unknown>>) =>
        list
          .filter((item) => !isBlockedEitherWay(actor.uid, String(item.uid || '')))
          .map((item) => {
            const prefs = getUserCommsPreferences(String(item.uid || ''));
            return {
              ...item,
              isOnline: prefs.showOnlineStatus ? Boolean(item.isOnline) : false,
              lastSeenAt: prefs.showLastActive ? item.lastSeenAt ?? null : null,
            };
          });
      res.setHeader('Cache-Control', 'no-store');
      return res.json({
        ok: true,
        friends: sanitizeList(data.friends),
        trustedFriends: sanitizeList(data.trustedFriends),
        incomingRequests: sanitizeList(data.incomingRequests),
        outgoingRequests: sanitizeList(data.outgoingRequests),
      });
    } catch (err) {
      return res.status(500).json({
        error: err instanceof Error ? err.message : 'Unable to load friends list.',
      });
    }
  });

  app.post('/api/social/friends/request', socialLimiter, requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const actor = req.user!;
      const targetUid = typeof req.body?.targetUid === 'string' ? req.body.targetUid.trim() : '';
      if (!targetUid) {
        return res.status(400).json({ error: 'targetUid is required.' });
      }
      if (isBlockedEitherWay(actor.uid, targetUid)) {
        return res.status(403).json({ error: 'Cannot send a friend request to this user.' });
      }
      const result = await sendFriendRequest({ requesterUid: actor.uid, targetUid });
      notifyUserEvent(targetUid, {
        type: 'social:friend_update',
        fromUid: actor.uid,
        fromName: actor.displayName,
        status: result.status,
      });
      return res.status(201).json({ ok: true, ...result });
    } catch (err) {
      return res.status(400).json({
        error: err instanceof Error ? err.message : 'Unable to send friend request.',
      });
    }
  });

  app.post('/api/social/friends/respond', socialLimiter, requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const actor = req.user!;
      const requesterUid = typeof req.body?.requesterUid === 'string' ? req.body.requesterUid.trim() : '';
      const action = req.body?.action === 'decline' ? 'decline' : 'accept';
      if (!requesterUid) {
        return res.status(400).json({ error: 'requesterUid is required.' });
      }
      const result = await respondToFriendRequest({
        actorUid: actor.uid,
        requesterUid,
        action,
      });
      notifyUserEvent(requesterUid, {
        type: 'social:friend_update',
        fromUid: actor.uid,
        fromName: actor.displayName,
        status: result.status,
      });
      return res.json({ ok: true, ...result });
    } catch (err) {
      return res.status(400).json({
        error: err instanceof Error ? err.message : 'Unable to respond to friend request.',
      });
    }
  });

  app.post('/api/social/friends/trusted', socialLimiter, requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const actor = req.user!;
      const targetUid = typeof req.body?.targetUid === 'string' ? req.body.targetUid.trim() : '';
      if (!targetUid) {
        return res.status(400).json({ error: 'targetUid is required.' });
      }
      const result = await toggleTrustedFriend({ actorUid: actor.uid, targetUid });
      return res.json({ ok: true, ...result });
    } catch (err) {
      return res.status(400).json({
        error: err instanceof Error ? err.message : 'Unable to update Trusted Friend status.',
      });
    }
  });

  app.delete('/api/social/friends/:targetUid', socialLimiter, requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const actor = req.user!;
      const targetUid = String(req.params.targetUid || '').trim();
      if (!targetUid) return res.status(400).json({ error: 'targetUid is required.' });
      await removeFriendship({ actorUid: actor.uid, targetUid });
      return res.json({ ok: true });
    } catch (err) {
      return res.status(400).json({
        error: err instanceof Error ? err.message : 'Unable to remove friend.',
      });
    }
  });

  app.post('/api/social/dm/open', socialLimiter, requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const actor = req.user!;
      const targetUid = typeof req.body?.targetUid === 'string' ? req.body.targetUid.trim() : '';
      if (!targetUid) {
        return res.status(400).json({ error: 'targetUid is required.' });
      }
      if (isBlockedEitherWay(actor.uid, targetUid)) {
        return res.status(403).json({ error: 'Cannot message this user due to block settings.' });
      }
      const targetPrefs = getUserCommsPreferences(targetUid);
      if (targetPrefs.whoCanMessage === 'nobody') {
        return res.status(403).json({ error: 'This user is not accepting direct messages right now.' });
      }
      if (targetPrefs.whoCanMessage === 'friends_only') {
        const friends = await areUsersFriends(actor.uid, targetUid);
        if (!friends) {
          return res.status(403).json({
            error: 'This user only accepts direct messages from accepted friends. Send a friend request first.',
          });
        }
      }
      await upsertUserRecord({
        uid: actor.uid,
        email: actor.email,
        displayName: actor.displayName,
      });
      const result = await openOrCreateDirectMessageRoom({
        actorUid: actor.uid,
        actorName: actor.displayName,
        targetUid,
      });
      notifyUserEvent(targetUid, {
        type: 'social:dm_opened',
        serverId: result.server.id,
        fromUid: actor.uid,
        fromName: actor.displayName,
      });
      return res.json({
        ok: true,
        server: result.server,
        target: {
          uid: result.targetUser.id,
          username: result.targetUser.username,
          displayName: result.targetUser.displayName,
        },
      });
    } catch (err) {
      return res.status(400).json({
        error: err instanceof Error ? err.message : 'Unable to open direct chat.',
      });
    }
  });

  app.get('/api/social/stories', socialLimiter, requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const actor = req.user!;
      const stories = await listVisibleSocialStories(actor.uid);
      res.setHeader('Cache-Control', 'no-store');
      return res.json({ ok: true, stories });
    } catch (err) {
      return res.status(500).json({
        error: err instanceof Error ? err.message : 'Unable to load stories.',
      });
    }
  });

  app.post('/api/social/stories', socialLimiter, requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const actor = req.user!;
      const profile = await getOrSyncSocialProfile({
        uid: actor.uid,
        email: actor.email,
        displayName: actor.displayName,
      });
      const story = await createSocialStory({
        authorUid: actor.uid,
        authorName: profile.displayName || actor.displayName,
        authorUsername: profile.username || '',
        caption: typeof req.body?.caption === 'string' ? req.body.caption : '',
        mediaUrl: typeof req.body?.mediaUrl === 'string' ? req.body.mediaUrl : null,
        bgGradient: typeof req.body?.bgGradient === 'string' ? req.body.bgGradient : undefined,
        trustedOnly: Boolean(req.body?.trustedOnly),
      });
      return res.status(201).json({ ok: true, story });
    } catch (err) {
      return res.status(400).json({
        error: err instanceof Error ? err.message : 'Unable to publish story.',
      });
    }
  });

  app.post('/api/social/translate', socialLimiter, requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const text = typeof req.body?.text === 'string' ? req.body.text.trim() : '';
      const targetLanguage =
        typeof req.body?.targetLanguage === 'string' && req.body.targetLanguage.trim()
          ? req.body.targetLanguage.trim().slice(0, 40)
          : 'English';
      if (!text) {
        return res.status(400).json({ error: 'Text to translate is required.' });
      }
      if (text.length > 2000) {
        return res.status(400).json({ error: 'Message is too long to translate (max 2000 characters).' });
      }

      let translated = '';
      await geminiProvider.streamChat(
        {
          model: 'apexnova-turbo',
          mode: 'instant',
          performanceMode: 'quick',
          message: `Translate the following chat message cleanly into ${targetLanguage}. Preserve emojis, slang vibe, and @mentions exactly. Output ONLY the translated text with no quotes or preamble.\n\nMessage:\n${text}`,
          history: [],
          attachments: [],
          webSearchEnabled: false,
          personality: 'balanced',
          responseLength: 'concise',
          customInstructions: 'Return only the direct translation. No commentary.',
          memories: [],
        },
        {
          onDelta: (d) => {
            translated += d;
          },
          onSources: () => {},
          onDone: () => {},
          onError: (err) => {
            console.error('[SocialTranslate] error:', err);
          },
        }
      );

      return res.json({
        ok: true,
        targetLanguage,
        translatedText: translated.trim() || text,
      });
    } catch (err) {
      return res.status(500).json({
        error: err instanceof Error ? err.message : 'Translation failed.',
      });
    }
  });

  app.get('/api/rewards/status', socialLimiter, requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const actor = req.user!;
      const status = await getRewardStatusForUser({
        uid: actor.uid,
        email: actor.email,
        displayName: actor.displayName,
        liveOnlineUids: getLiveOnlineUserIds(),
      });
      res.setHeader('Cache-Control', 'no-store');
      return res.json({ ok: true, reward: status });
    } catch (err) {
      return res.status(500).json({
        error: err instanceof Error ? err.message : 'Unable to load reward progress.',
      });
    }
  });

  app.post('/api/rewards/register-referral', socialLimiter, requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const actor = req.user!;
      const referralCode = typeof req.body?.referralCode === 'string' ? req.body.referralCode : '';
      const result = await registerReferralInvite({
        inviteeUid: actor.uid,
        inviteeEmail: actor.email,
        inviteeDisplayName: actor.displayName,
        referralCode,
      });
      if (!result.ok) {
        return res.status(400).json({ ok: false, error: result.reason });
      }
      return res.json({ ok: true, referrerName: result.referrerName });
    } catch (err) {
      return res.status(400).json({
        error: err instanceof Error ? err.message : 'Could not link referral code.',
      });
    }
  });

  app.post('/api/rewards/heartbeat', socialLimiter, requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const actor = req.user!;
      const hb = await recordVerifiedPresenceHeartbeat({
        uid: actor.uid,
        email: actor.email,
        displayName: actor.displayName,
      });
      return res.json({ ok: true, ...hb });
    } catch (err) {
      return res.status(500).json({
        error: err instanceof Error ? err.message : 'Could not record online presence.',
      });
    }
  });

  app.post('/api/rewards/feedback', socialLimiter, requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const actor = req.user!;
      const rating = Number(req.body?.rating || 0);
      const comment = typeof req.body?.comment === 'string' ? req.body.comment : '';
      if (!Number.isFinite(rating) || rating < 1 || rating > 5) {
        return res.status(400).json({ error: 'Please select a star rating from 1 to 5.' });
      }
      await submitUserFeedback({
        uid: actor.uid,
        email: actor.email,
        displayName: actor.displayName,
        rating,
        comment,
      });
      const status = await getRewardStatusForUser({
        uid: actor.uid,
        email: actor.email,
        displayName: actor.displayName,
        liveOnlineUids: getLiveOnlineUserIds(),
      });
      return res.json({ ok: true, reward: status });
    } catch (err) {
      return res.status(400).json({
        error: err instanceof Error ? err.message : 'Could not save feedback.',
      });
    }
  });

  app.post('/api/rewards/claim', socialLimiter, requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const actor = req.user!;
      const claimed = await claimVerifiedReward({
        uid: actor.uid,
        email: actor.email,
        displayName: actor.displayName,
        liveOnlineUids: getLiveOnlineUserIds(),
      });
      return res.json(claimed);
    } catch (err) {
      return res.status(400).json({
        error: err instanceof Error ? err.message : 'Reward requirements not yet met.',
      });
    }
  });
}
