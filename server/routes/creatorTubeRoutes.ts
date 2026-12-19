import type { Express, RequestHandler } from 'express';
import { requireAuth, type AuthenticatedRequest } from '../../src/middleware/auth.ts';
import { isOwnerAdminEmail, verifyFirebaseBearerUser } from '../contactStore.ts';
import {
  addCommentToPublishedCreation,
  createCreatorChannel,
  createPublishedCreation,
  deletePublishedCreation,
  ensureOfficialCreatorChannel,
  findTransactionByIdOrOrderRef,
  flagPublishedCreation,
  getPublishedCreationById,
  getUserStudioModerationStatus,
  listCreatorChannels,
  listPublishedCreations,
  recordPaymentTransaction,
  recordStudioModerationStrike,
  STUDIO_MAX_STRIKES,
  toggleFollowCreatorChannel,
  toggleLikePublishedCreation,
  updateCreatorChannel,
  updatePublishedCreation,
  VALID_STUDIO_KINDS,
  type StudioCreationKind,
} from '../../src/db/repository.ts';
import { getOwnerPayoutSummary, validateUpiTransactionIdFormat } from '../payoutVault.ts';
import { getVerifiedPlayEntitlement } from '../playBillingService.ts';
import {
  screenStudioContentSafety,
  VALID_FLAG_CATEGORIES,
  type StudioSafetyCategory,
} from '../studioSafety.ts';

export interface MountCreatorTubeRoutesDeps {
  socialLimiter: RequestHandler;
}

export function mountCreatorTubeRoutes(
  app: Express,
  deps: MountCreatorTubeRoutesDeps
): void {
  const { socialLimiter } = deps;

  app.get('/api/creator/channels', socialLimiter, async (req, res) => {
    try {
      let viewerUid: string | null = null;
      let viewerEmail = '';
      if (req.headers.authorization?.startsWith('Bearer ')) {
        const verified = await verifyFirebaseBearerUser(req.headers.authorization).catch(() => null);
        if (verified) {
          viewerUid = verified.uid;
          viewerEmail = verified.email;
        }
      }
      const mine = req.query.mine === 'true';
      const search = typeof req.query.search === 'string' ? req.query.search : undefined;
      if (mine && !viewerUid) {
        return res.status(401).json({ error: 'Sign in to view your channels.' });
      }
      const channels = await listCreatorChannels({
        ownerUid: mine ? viewerUid! : undefined,
        ownerEmail: mine ? viewerEmail : undefined,
        search,
        viewerUid,
      });
      return res.json({ ok: true, channels });
    } catch (err) {
      return res.status(500).json({
        error: err instanceof Error ? err.message : 'Unable to load creator channels.',
      });
    }
  });

  app.post('/api/creator/channels', socialLimiter, requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const actor = req.user!;
      const modStatus = await getUserStudioModerationStatus(actor.uid);
      if (modStatus.isBanned && !actor.isOwnerAdmin) {
        return res.status(403).json({
          error: `Your account is permanently banned from ApexNova Studio (${modStatus.strikesCount}/${STUDIO_MAX_STRIKES} safety flags).`,
          studioBanned: true,
          strikesCount: modStatus.strikesCount,
        });
      }
      const safety = screenStudioContentSafety({
        title: String(req.body?.name || ''),
        description: String(req.body?.bio || ''),
      });
      if (!safety.safe) {
        const strike = await recordStudioModerationStrike({
          targetUid: actor.uid,
          targetEmail: actor.email,
          category: safety.category || 'safety_violation',
          reason: safety.reason || 'Blocked unsafe channel metadata.',
          source: 'auto_safety',
        });
        return res.status(403).json({
          error: `${safety.reason} (Safety Strike ${strike.strikesCount}/${strike.maxStrikes}${strike.isBanned ? ' — PERMANENT STUDIO BAN APPLIED' : ''})`,
          safetyBlocked: true,
          strike,
        });
      }
      const channel = await createCreatorChannel({
        ownerUid: actor.uid,
        ownerEmail: actor.email,
        name: String(req.body?.name || ''),
        handle: typeof req.body?.handle === 'string' ? req.body.handle : undefined,
        bio: typeof req.body?.bio === 'string' ? req.body.bio : undefined,
        avatarEmoji: typeof req.body?.avatarEmoji === 'string' ? req.body.avatarEmoji : undefined,
        iconUrl: typeof req.body?.iconUrl === 'string' ? req.body.iconUrl : null,
        avatarUrl: typeof req.body?.avatarUrl === 'string' ? req.body.avatarUrl : null,
        bannerUrl: typeof req.body?.bannerUrl === 'string' ? req.body.bannerUrl : null,
        bannerGradient: typeof req.body?.bannerGradient === 'string' ? req.body.bannerGradient : undefined,
        category: typeof req.body?.category === 'string' ? req.body.category : undefined,
      });
      return res.status(201).json({ ok: true, channel });
    } catch (err) {
      return res.status(400).json({
        error: err instanceof Error ? err.message : 'Could not create creator channel.',
      });
    }
  });

  app.patch('/api/creator/channels/:id', socialLimiter, requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const actor = req.user!;
      const modStatus = await getUserStudioModerationStatus(actor.uid);
      if (modStatus.isBanned && !actor.isOwnerAdmin) {
        return res.status(403).json({
          error: `Your account is permanently banned from ApexNova Studio (${modStatus.strikesCount}/${STUDIO_MAX_STRIKES} safety flags).`,
          studioBanned: true,
        });
      }
      if (typeof req.body?.name === 'string' || typeof req.body?.bio === 'string') {
        const safety = screenStudioContentSafety({
          title: String(req.body?.name || 'Channel'),
          description: String(req.body?.bio || ''),
        });
        if (!safety.safe) {
          return res.status(403).json({ error: safety.reason || 'Blocked unsafe channel metadata.', safetyBlocked: true });
        }
      }
      const updated = await updateCreatorChannel({
        channelId: String(req.params.id || ''),
        actorUid: actor.uid,
        actorEmail: actor.email,
        isOwnerAdmin: actor.isOwnerAdmin,
        name: typeof req.body?.name === 'string' ? req.body.name : undefined,
        handle: typeof req.body?.handle === 'string' ? req.body.handle : undefined,
        bio: typeof req.body?.bio === 'string' ? req.body.bio : undefined,
        avatarEmoji: typeof req.body?.avatarEmoji === 'string' ? req.body.avatarEmoji : undefined,
        iconUrl: req.body?.iconUrl !== undefined ? (typeof req.body.iconUrl === 'string' ? req.body.iconUrl : null) : undefined,
        avatarUrl: req.body?.avatarUrl !== undefined ? (typeof req.body.avatarUrl === 'string' ? req.body.avatarUrl : null) : undefined,
        bannerUrl: req.body?.bannerUrl !== undefined ? (typeof req.body.bannerUrl === 'string' ? req.body.bannerUrl : null) : undefined,
        bannerGradient: typeof req.body?.bannerGradient === 'string' ? req.body.bannerGradient : undefined,
        category: typeof req.body?.category === 'string' ? req.body.category : undefined,
      });
      if (!updated.ok) {
        return res.status(updated.status).json({ error: updated.error });
      }
      return res.json({ ok: true, channel: updated.channel });
    } catch (err) {
      return res.status(400).json({
        error: err instanceof Error ? err.message : 'Could not update creator channel.',
      });
    }
  });

  app.post(
    '/api/creator/channels/:id/follow',
    socialLimiter,
    requireAuth,
    async (req: AuthenticatedRequest, res) => {
      try {
        const actor = req.user!;
        const result = await toggleFollowCreatorChannel({
          channelId: String(req.params.id || ''),
          followerUid: actor.uid,
          followerName: actor.displayName,
        });
        if (!result) return res.status(404).json({ error: 'Channel not found.' });
        return res.json({ ok: true, ...result });
      } catch (err) {
        return res.status(400).json({
          error: err instanceof Error ? err.message : 'Could not update follow status.',
        });
      }
    }
  );

  app.get('/api/creator/moderation/status', socialLimiter, requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const status = await getUserStudioModerationStatus(req.user!.uid);
      return res.json({ ok: true, status });
    } catch (err) {
      return res.status(500).json({
        error: err instanceof Error ? err.message : 'Could not check Studio safety status.',
      });
    }
  });

  app.get('/api/creator/creations', socialLimiter, async (req, res) => {
    try {
      let viewerUid: string | null = null;
      const authHeader =
        (typeof req.headers['x-apex-auth-token'] === 'string' && req.headers['x-apex-auth-token']) ||
        (typeof req.headers.authorization === 'string' && req.headers.authorization) ||
        '';
      if (authHeader.startsWith('Bearer ')) {
        const verified = await verifyFirebaseBearerUser(authHeader).catch(() => null);
        if (verified) viewerUid = verified.uid;
      }

      const kind = typeof req.query.kind === 'string' ? req.query.kind : undefined;
      const channelId = typeof req.query.channelId === 'string' ? req.query.channelId : undefined;
      const channelHandle = typeof req.query.channel === 'string' ? req.query.channel : undefined;
      const category = typeof req.query.category === 'string' ? req.query.category : undefined;
      const search = typeof req.query.search === 'string' ? req.query.search : undefined;
      const tag = typeof req.query.tag === 'string' ? req.query.tag : undefined;
      const dateRaw = typeof req.query.dateRange === 'string' ? req.query.dateRange : 'all';
      const dateRange =
        dateRaw === 'today' || dateRaw === 'week' || dateRaw === 'month' ? dateRaw : 'all';
      const srcRaw = typeof req.query.sourceFilter === 'string' ? req.query.sourceFilter : 'all';
      const sourceFilter = srcRaw === 'apex' || srcRaw === 'external' ? srcRaw : 'all';
      const minLikes = req.query.minLikes ? Number(req.query.minLikes) : undefined;
      const minViews = req.query.minViews ? Number(req.query.minViews) : undefined;
      const sortRaw = typeof req.query.sort === 'string' ? req.query.sort : 'popular';
      const sort =
        sortRaw === 'newest' || sortRaw === 'views' || sortRaw === 'trending' ? sortRaw : 'popular';
      const includeDrafts = req.query.includeDrafts === 'true' && Boolean(viewerUid);
      const mineOnly = req.query.mine === 'true' && Boolean(viewerUid);

      const creations = await listPublishedCreations({
        kind,
        channelId,
        channelHandle,
        category,
        search,
        tag,
        dateRange,
        sourceFilter,
        minLikes: Number.isFinite(minLikes) ? minLikes : undefined,
        minViews: Number.isFinite(minViews) ? minViews : undefined,
        sort,
        viewerUid,
        includeDrafts,
        mineOnly,
      });
      return res.json({ ok: true, creations });
    } catch (err) {
      return res.status(500).json({
        error: err instanceof Error ? err.message : 'Unable to load published creations.',
      });
    }
  });

  app.get('/api/creator/creations/:id', socialLimiter, async (req, res) => {
    try {
      let viewerUid: string | null = null;
      let isAdmin = false;
      const authHeader =
        (typeof req.headers['x-apex-auth-token'] === 'string' && req.headers['x-apex-auth-token']) ||
        (typeof req.headers.authorization === 'string' && req.headers.authorization) ||
        '';
      if (authHeader.startsWith('Bearer ')) {
        const verified = await verifyFirebaseBearerUser(authHeader).catch(() => null);
        if (verified) {
          viewerUid = verified.uid;
          isAdmin = isOwnerAdminEmail(verified.email);
        }
      }

      const creation = await getPublishedCreationById(String(req.params.id || ''), false);
      if (!creation || creation.moderationStatus === 'removed') {
        return res.status(404).json({ error: 'Creation not found.' });
      }
      if (creation.moderationStatus === 'draft') {
        if (!viewerUid || (creation.authorUid !== viewerUid && !isAdmin)) {
          return res.status(404).json({ error: 'Creation not found.' });
        }
        return res.json({ ok: true, creation });
      }
      const viewed = await getPublishedCreationById(String(req.params.id || ''), true);
      return res.json({ ok: true, creation: viewed || creation });
    } catch (err) {
      return res.status(400).json({
        error: err instanceof Error ? err.message : 'Unable to load creation.',
      });
    }
  });

  app.post('/api/creator/creations', socialLimiter, requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const actor = req.user!;
      const modStatus = await getUserStudioModerationStatus(actor.uid);
      if (modStatus.isBanned && !actor.isOwnerAdmin) {
        return res.status(403).json({
          error: `Upload blocked: Your account is permanently banned from ApexNova Studio after reaching ${modStatus.strikesCount}/${STUDIO_MAX_STRIKES} safety flags.`,
          studioBanned: true,
          strikesCount: modStatus.strikesCount,
        });
      }

      const kindRaw = String(req.body?.kind || 'video');
      const kind: StudioCreationKind = (VALID_STUDIO_KINDS as readonly string[]).includes(kindRaw)
        ? (kindRaw as StudioCreationKind)
        : 'other';

      const isDraft = Boolean(req.body?.isDraft);
      const title = String(req.body?.title || '');
      const description = typeof req.body?.description === 'string' ? req.body.description : '';
      const tags = Array.isArray(req.body?.tags) ? req.body.tags.map((t: unknown) => String(t)) : [];
      const htmlGameCode = typeof req.body?.htmlGameCode === 'string' ? req.body.htmlGameCode : null;
      const promptText = typeof req.body?.promptText === 'string' ? req.body.promptText : null;
      const mediaFileName = typeof req.body?.mediaFileName === 'string' ? req.body.mediaFileName : null;

      const safety = screenStudioContentSafety({
        title: title || (isDraft ? 'Untitled Draft' : ''),
        description,
        tags,
        fileName: mediaFileName,
        promptText,
        htmlGameCode,
      });

      if (!safety.safe) {
        const strike = await recordStudioModerationStrike({
          targetUid: actor.uid,
          targetEmail: actor.email,
          category: safety.category || 'safety_violation',
          reason: safety.reason || 'Content violated ApexNova Studio Safety Policy.',
          source: 'auto_safety',
        });
        return res.status(403).json({
          error: `Safety Violation Blocked: ${safety.reason} Strike ${strike.strikesCount}/${strike.maxStrikes}.${strike.isBanned ? ' You have reached 8 flags and are now permanently banned from ApexNova Studio.' : ''}`,
          safetyBlocked: true,
          strike,
        });
      }

      const creation = await createPublishedCreation({
        channelId: String(req.body?.channelId || ''),
        authorUid: actor.uid,
        authorEmail: actor.email,
        kind,
        title,
        description,
        category: typeof req.body?.category === 'string' ? req.body.category : 'General',
        tags,
        mediaUrl: typeof req.body?.mediaUrl === 'string' ? req.body.mediaUrl : null,
        thumbnailUrl: typeof req.body?.thumbnailUrl === 'string' ? req.body.thumbnailUrl : null,
        mediaMimeType: typeof req.body?.mediaMimeType === 'string' ? req.body.mediaMimeType : null,
        mediaFileName,
        mediaSizeBytes:
          typeof req.body?.mediaSizeBytes === 'number' ? req.body.mediaSizeBytes : null,
        htmlGameCode,
        promptText,
        madeOutsideApex: Boolean(req.body?.madeOutsideApex),
        endScreen: req.body?.endScreen && typeof req.body.endScreen === 'object' ? req.body.endScreen : null,
        isDraft,
      });
      return res.status(201).json({ ok: true, creation });
    } catch (err) {
      return res.status(400).json({
        error: err instanceof Error ? err.message : 'Could not publish creation.',
      });
    }
  });

  app.post(
    '/api/creator/creations/:id/flag',
    socialLimiter,
    requireAuth,
    async (req: AuthenticatedRequest, res) => {
      try {
        const actor = req.user!;
        const catRaw = String(req.body?.category || 'nudity').trim().toLowerCase();
        const category: StudioSafetyCategory =
          catRaw in VALID_FLAG_CATEGORIES ? (catRaw as StudioSafetyCategory) : 'nudity';
        const reason =
          typeof req.body?.reason === 'string' && req.body.reason.trim()
            ? req.body.reason.trim().slice(0, 300)
            : VALID_FLAG_CATEGORIES[category];

        const result = await flagPublishedCreation({
          creationId: String(req.params.id || ''),
          reporterUid: actor.uid,
          category,
          reason,
          isAdmin: actor.isOwnerAdmin,
        });
        if (!result) return res.status(404).json({ error: 'Creation not found.' });
        return res.json({ ok: true, ...result });
      } catch (err) {
        return res.status(400).json({
          error: err instanceof Error ? err.message : 'Could not submit safety flag.',
        });
      }
    }
  );

  app.post(
    '/api/creator/creations/:id/like',
    socialLimiter,
    requireAuth,
    async (req: AuthenticatedRequest, res) => {
      try {
        const actor = req.user!;
        const result = await toggleLikePublishedCreation(String(req.params.id || ''), actor.uid);
        if (!result) return res.status(404).json({ error: 'Creation not found.' });
        return res.json({ ok: true, ...result });
      } catch (err) {
        return res.status(400).json({
          error: err instanceof Error ? err.message : 'Could not update like.',
        });
      }
    }
  );

  app.post(
    '/api/creator/creations/:id/comments',
    socialLimiter,
    requireAuth,
    async (req: AuthenticatedRequest, res) => {
      try {
        const actor = req.user!;
        const text = String(req.body?.text || '');
        const safety = screenStudioContentSafety({ description: text });
        if (!safety.safe) {
          return res.status(403).json({
            error: `Comment blocked by Safety Shield: ${safety.reason}`,
          });
        }
        const result = await addCommentToPublishedCreation({
          creationId: String(req.params.id || ''),
          authorUid: actor.uid,
          authorName: actor.displayName,
          text,
        });
        if (!result) return res.status(404).json({ error: 'Creation not found.' });
        return res.status(201).json({ ok: true, ...result });
      } catch (err) {
        return res.status(400).json({
          error: err instanceof Error ? err.message : 'Could not add comment.',
        });
      }
    }
  );

  app.patch(
    '/api/creator/creations/:id',
    socialLimiter,
    requireAuth,
    async (req: AuthenticatedRequest, res) => {
      try {
        const actor = req.user!;
        const title = typeof req.body?.title === 'string' ? req.body.title : undefined;
        const description =
          typeof req.body?.description === 'string' ? req.body.description : undefined;
        const tags = Array.isArray(req.body?.tags)
          ? req.body.tags.map((t: unknown) => String(t))
          : undefined;

        const safety = screenStudioContentSafety({
          title: title || '',
          description: description || '',
          tags: tags || [],
        });
        if (!safety.safe) {
          return res.status(403).json({
            error: `Edit blocked by Safety Shield: ${safety.reason}`,
          });
        }

        const kindRaw =
          typeof req.body?.kind === 'string' ? req.body.kind.trim().toLowerCase() : undefined;
        const kind: StudioCreationKind | undefined =
          kindRaw && (VALID_STUDIO_KINDS as readonly string[]).includes(kindRaw)
            ? (kindRaw as StudioCreationKind)
            : undefined;

        const result = await updatePublishedCreation({
          id: String(req.params.id || ''),
          actorUid: actor.uid,
          isOwnerAdmin: actor.isOwnerAdmin,
          title,
          description,
          category: typeof req.body?.category === 'string' ? req.body.category : undefined,
          tags,
          thumbnailUrl:
            req.body?.thumbnailUrl !== undefined
              ? typeof req.body.thumbnailUrl === 'string'
                ? req.body.thumbnailUrl
                : null
              : undefined,
          mediaUrl:
            req.body?.mediaUrl !== undefined
              ? typeof req.body.mediaUrl === 'string'
                ? req.body.mediaUrl
                : null
              : undefined,
          mediaMimeType:
            req.body?.mediaMimeType !== undefined
              ? typeof req.body.mediaMimeType === 'string'
                ? req.body.mediaMimeType
                : null
              : undefined,
          mediaFileName:
            req.body?.mediaFileName !== undefined
              ? typeof req.body.mediaFileName === 'string'
                ? req.body.mediaFileName
                : null
              : undefined,
          mediaSizeBytes:
            req.body?.mediaSizeBytes !== undefined
              ? typeof req.body.mediaSizeBytes === 'number'
                ? req.body.mediaSizeBytes
                : null
              : undefined,
          kind,
          isDraft:
            typeof req.body?.isDraft === 'boolean' ? Boolean(req.body.isDraft) : undefined,
          endScreen:
            req.body?.endScreen !== undefined
              ? req.body.endScreen && typeof req.body.endScreen === 'object'
                ? req.body.endScreen
                : null
              : undefined,
        });
        if (!result.ok) return res.status(result.status).json({ error: result.error });
        return res.json({ ok: true, creation: result.creation });
      } catch (err) {
        return res.status(400).json({
          error: err instanceof Error ? err.message : 'Could not update creation.',
        });
      }
    }
  );

  app.delete(
    '/api/creator/creations/:id',
    socialLimiter,
    requireAuth,
    async (req: AuthenticatedRequest, res) => {
      try {
        const actor = req.user!;
        const result = await deletePublishedCreation(
          String(req.params.id || ''),
          actor.uid,
          actor.isOwnerAdmin
        );
        if (!result.ok) return res.status(result.status).json({ error: result.error });
        return res.json({ ok: true });
      } catch (err) {
        return res.status(400).json({
          error: err instanceof Error ? err.message : 'Could not delete creation.',
        });
      }
    }
  );

  app.post(
    '/api/creator/creations/:id/promote',
    socialLimiter,
    requireAuth,
    async (req: AuthenticatedRequest, res) => {
      try {
        const actor = req.user!;
        const creationId = String(req.params.id || '').trim();
        const existing = await getPublishedCreationById(creationId, false);
        if (!existing || existing.moderationStatus === 'removed') {
          return res.status(404).json({ error: 'Creation not found.' });
        }
        if (existing.authorUid !== actor.uid && !actor.isOwnerAdmin) {
          return res.status(403).json({ error: 'Only the creator or admin can promote this video.' });
        }

        const tierRaw = String(req.body?.tier || 'boost_starter').trim();
        const tierConfig: Record<string, { label: string; durationDays: number; budgetInrPaise: number; budgetUsdCents: number }> = {
          boost_starter: { label: 'Starter Spotlight · 48h', durationDays: 2, budgetInrPaise: 9900, budgetUsdCents: 199 },
          boost_pro: { label: 'Pro Feed Boost · 7 Days', durationDays: 7, budgetInrPaise: 29900, budgetUsdCents: 499 },
          boost_viral: { label: 'Sovereign Top Banner · 30 Days', durationDays: 30, budgetInrPaise: 79900, budgetUsdCents: 1299 },
        };
        const chosen = tierConfig[tierRaw] || tierConfig.boost_starter;
        const paymentReference = String(req.body?.paymentReference || '').trim();
        const billingChannel = req.body?.billingChannel === 'google_play' ? 'google_play' : 'web_upi';

        let verifiedActive = Boolean(actor.isOwnerAdmin);
        let normalizedOrderRef = paymentReference || `FOUNDER-${Date.now()}`;

        if (!verifiedActive) {
          if (billingChannel === 'google_play') {
            if (paymentReference.length < 10) {
              return res.status(400).json({
                error: 'Valid Google Play purchase token (min 10 characters) is required to activate promotion.',
              });
            }
            const existingPlayTx = await findTransactionByIdOrOrderRef(paymentReference).catch(() => null);
            const playEntitlement = getVerifiedPlayEntitlement(actor.uid);
            const matchesCompletedPlayTx = Boolean(
              existingPlayTx &&
                (existingPlayTx.status === 'completed' || existingPlayTx.status === 'verified') &&
                existingPlayTx.buyerUid === actor.uid
            );
            const matchesPlayPurchaseToken = Boolean(
              playEntitlement?.lastOrderId && playEntitlement.lastOrderId === paymentReference
            );
            if (!matchesCompletedPlayTx && !matchesPlayPurchaseToken) {
              return res.status(402).json({
                error: 'Google Play promotion payment could not be verified yet. Complete checkout via Google Play Billing first.',
              });
            }
            verifiedActive = true;
            normalizedOrderRef = paymentReference;
          } else {
            const utrCheck = validateUpiTransactionIdFormat(paymentReference);
            if (!utrCheck.valid) {
              return res.status(400).json({
                error: utrCheck.reason || 'Valid 12-digit UPI UTR transaction ID is required to submit promotion payment.',
              });
            }
            normalizedOrderRef = utrCheck.normalized;
            const existingTx = await findTransactionByIdOrOrderRef(normalizedOrderRef).catch(() => null);
            if (
              existingTx &&
              (existingTx.status === 'completed' || existingTx.status === 'verified') &&
              (existingTx.buyerUid === actor.uid ||
                (actor.email && existingTx.buyerEmail?.toLowerCase() === actor.email.toLowerCase()))
            ) {
              verifiedActive = true;
            } else {
              await recordPaymentTransaction({
                transactionId: normalizedOrderRef,
                orderRef: `PROMO-${creationId}-${Date.now()}`,
                paymentMethod: 'upi',
                itemId: `creator_promo_${tierRaw}`,
                itemName: `Promote Video: ${existing.title.slice(0, 60)} (${chosen.label})`,
                buyerUid: actor.uid,
                buyerEmail: actor.email || '',
                amountInrPaise: chosen.budgetInrPaise,
                currency: 'INR',
                payoutAccountMasked: getOwnerPayoutSummary().maskedUpi,
                status: 'pending_owner_confirmation',
                gatewayStatusNote: `Creator promotion (${creationId}, ${tierRaw}) by ${actor.displayName || existing.channel?.name || 'Creator'} awaiting UTR confirmation.`,
              }).catch(() => {});
            }
          }
        }

        const nowMs = Date.now();
        const expiresAt = new Date(nowMs + chosen.durationDays * 86_400_000).toISOString();
        const currentTags = Array.isArray(existing.tagsJson) ? existing.tagsJson : [];
        const mergedTags = verifiedActive
          ? Array.from(new Set([...currentTags.filter((t) => !t.startsWith('promo:')), 'promoted', `promo:${tierRaw}`]))
          : Array.from(new Set([...currentTags.filter((t) => !t.startsWith('promo:')), `promo_pending:${tierRaw}`]));
        const nextEndScreen = {
          ...(existing.endScreenJson && typeof existing.endScreenJson === 'object'
            ? existing.endScreenJson
            : { enabled: true, headline: existing.title, ctaLabel: 'Promoted Creator Showcase' }),
          promotion: {
            active: verifiedActive,
            status: verifiedActive ? 'active' : 'pending_verification',
            tier: tierRaw,
            badgeLabel: verifiedActive ? chosen.label : `${chosen.label} (Verifying Payment)`,
            billingChannel,
            orderRef: normalizedOrderRef,
            promotedAt: new Date(nowMs).toISOString(),
            expiresAt,
          },
        };

        const updated = await updatePublishedCreation({
          id: creationId,
          actorUid: actor.uid,
          isOwnerAdmin: actor.isOwnerAdmin,
          tags: mergedTags,
          endScreen: nextEndScreen,
        });
        if (!updated.ok) {
          return res.status(updated.status).json({ error: updated.error });
        }
        return res.status(verifiedActive ? 200 : 202).json({
          ok: true,
          pendingVerification: !verifiedActive,
          message: verifiedActive
            ? 'Promotion active! Your video now appears in the Promoted Discover spotlight.'
            : `Payment reference ${normalizedOrderRef} recorded and awaiting verification. Spotlight activates once confirmed.`,
          promotion: nextEndScreen.promotion,
          creation: updated.creation,
        });
      } catch (err) {
        return res.status(400).json({
          error: err instanceof Error ? err.message : 'Unable to promote creation right now.',
        });
      }
    }
  );

  void ensureOfficialCreatorChannel().catch((e) =>
    console.warn('[CreatorHub] Official channel seed warning:', e)
  );
}
