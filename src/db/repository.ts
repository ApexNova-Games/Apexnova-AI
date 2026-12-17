import crypto from 'crypto';
import { and, desc, eq, gt, gte, ilike, inArray, ne, or, sql } from 'drizzle-orm';
import { db } from './index.ts';
import {
  announcements,
  channelFollowers,
  chatServerMembers,
  chatServerMessages,
  chatServers,
  creatorChannels,
  friendships,
  publishedCreations,
  pushSubscriptions,
  referralSessions,
  sharedShowcase,
  socialStories,
  studioModerationStrikes,
  transactions,
  users,
  type CreationComment,
  type CreationEndScreenConfig,
} from './schema.ts';

function generateShortCode(prefix: string, bytes = 4): string {
  return `${prefix}${crypto.randomBytes(bytes).toString('hex').toUpperCase()}`;
}

function hashEmail(email: string): string {
  return crypto.createHash('sha256').update(email.trim().toLowerCase()).digest('hex');
}

export const REWARD_REQUIREMENTS = {
  minActiveFriends: 2,
  targetFriends: 3,
  minOnlineSeconds: 20 * 60, // 20 minutes = 1,200 seconds
  minFriendOnlineSeconds: 120, // Friends must be genuinely active (at least 2 minutes or currently live online)
  requiredStarRating: 5,
  rewardPassDays: 7,
  rewardBonusCredits: 500,
};

// ============================================================================
// 1. User Upsert, Presence Heartbeat & Anti-Cheat Verified Reward Program
// ============================================================================
export async function upsertUserRecord(params: {
  uid: string;
  email: string;
  displayName?: string;
  photoUrl?: string | null;
}) {
  const cleanName = (params.displayName || params.email.split('@')[0] || 'APEXNOVA Explorer').slice(0, 80);
  const cleanEmail = params.email.trim().toLowerCase();
  const initialCode = generateShortCode('APX-', 3);

  const [row] = await db
    .insert(users)
    .values({
      id: params.uid,
      email: cleanEmail,
      displayName: cleanName,
      photoUrl: params.photoUrl ?? null,
      referralCode: initialCode,
      lastSeenAt: new Date(),
      updatedAt: new Date(),
    })
    .onConflictDoUpdate({
      target: users.id,
      set: {
        email: cleanEmail,
        displayName: cleanName,
        photoUrl: params.photoUrl ?? undefined,
        lastSeenAt: new Date(),
        updatedAt: new Date(),
      },
    })
    .returning();

  return row;
}

export async function recordVerifiedPresenceHeartbeat(params: {
  uid: string;
  email: string;
  displayName?: string;
}): Promise<{ totalOnlineSeconds: number; addedSeconds: number }> {
  const user = await upsertUserRecord(params);
  const now = new Date();
  const lastHb = user.lastHeartbeatAt ? new Date(user.lastHeartbeatAt) : null;
  // Anti-cheat: cap each heartbeat credit to at most 45 seconds and require >= 10s elapsed
  let deltaSec = 0;
  if (!lastHb) {
    deltaSec = 15;
  } else {
    const elapsedSec = Math.floor((now.getTime() - lastHb.getTime()) / 1000);
    if (elapsedSec >= 10 && elapsedSec <= 120) {
      deltaSec = Math.min(45, elapsedSec);
    } else if (elapsedSec > 120) {
      // Freshly returned session — award 15s pulse for active presence
      deltaSec = 15;
    }
  }

  const nextTotal = (user.totalOnlineSeconds || 0) + deltaSec;
  await db
    .update(users)
    .set({
      totalOnlineSeconds: nextTotal,
      lastHeartbeatAt: now,
      lastSeenAt: now,
      updatedAt: now,
    })
    .where(eq(users.id, params.uid));

  // If this user was referred by someone, also credit their referral session online activity
  if (user.referredByUid) {
    await db
      .update(referralSessions)
      .set({
        inviteeOnlineSeconds: sql`${referralSessions.inviteeOnlineSeconds} + ${deltaSec}`,
        inviteeLastSeenAt: now,
        inviteeName: user.displayName,
      })
      .where(eq(referralSessions.inviteeUid, params.uid));
  }

  return { totalOnlineSeconds: nextTotal, addedSeconds: deltaSec };
}

export async function registerReferralInvite(params: {
  inviteeUid: string;
  inviteeEmail: string;
  inviteeDisplayName?: string;
  referralCode: string;
}): Promise<{ ok: boolean; reason?: string; referrerName?: string }> {
  const code = params.referralCode.trim().toUpperCase();
  if (!code || code.length < 4 || code.length > 32) {
    return { ok: false, reason: 'Invalid referral code format.' };
  }

  const invitee = await upsertUserRecord({
    uid: params.inviteeUid,
    email: params.inviteeEmail,
    displayName: params.inviteeDisplayName,
  });

  if (invitee.referredByUid) {
    return { ok: false, reason: 'Your account already has a linked inviter.' };
  }

  const [referrer] = await db
    .select()
    .from(users)
    .where(eq(users.referralCode, code))
    .limit(1);

  if (!referrer) {
    return { ok: false, reason: 'Referral code was not found.' };
  }

  // Strict anti-self-referral checks (UID and normalized email)
  if (
    referrer.id === invitee.id ||
    referrer.email.trim().toLowerCase() === invitee.email.trim().toLowerCase()
  ) {
    return { ok: false, reason: 'Self-referrals are not allowed.' };
  }

  const inviteeEmailHash = hashEmail(invitee.email);
  // Check if same email hash already referred by this referrer
  const existing = await db
    .select()
    .from(referralSessions)
    .where(
      and(
        eq(referralSessions.referrerUid, referrer.id),
        eq(referralSessions.inviteeEmailHash, inviteeEmailHash)
      )
    )
    .limit(1);

  if (existing.length > 0) {
    return { ok: false, reason: 'This friend account was already counted.' };
  }

  await db
    .insert(referralSessions)
    .values({
      referrerUid: referrer.id,
      inviteeUid: invitee.id,
      inviteeName: invitee.displayName,
      inviteeEmailHash,
      inviteeOnlineSeconds: Math.max(15, invitee.totalOnlineSeconds || 0),
      inviteeLastSeenAt: new Date(),
    })
    .onConflictDoNothing();

  await db
    .update(users)
    .set({
      referredByUid: referrer.id,
      updatedAt: new Date(),
    })
    .where(eq(users.id, invitee.id));

  return { ok: true, referrerName: referrer.displayName };
}

export async function submitUserFeedback(params: {
  uid: string;
  email: string;
  displayName?: string;
  rating: number;
  comment: string;
}) {
  const safeRating = Math.max(1, Math.min(5, Math.round(params.rating)));
  const cleanComment = params.comment.trim().slice(0, 600);
  if (cleanComment.length < 6) {
    throw new Error('Please write at least a short feedback note (6+ characters).');
  }
  await upsertUserRecord({
    uid: params.uid,
    email: params.email,
    displayName: params.displayName,
  });

  const [updated] = await db
    .update(users)
    .set({
      feedbackRating: safeRating,
      feedbackComment: cleanComment,
      feedbackSubmittedAt: new Date(),
      updatedAt: new Date(),
    })
    .where(eq(users.id, params.uid))
    .returning();

  return updated;
}

export async function getRewardStatusForUser(params: {
  uid: string;
  email: string;
  displayName?: string;
  liveOnlineUids: Set<string>;
}) {
  const user = await upsertUserRecord({
    uid: params.uid,
    email: params.email,
    displayName: params.displayName,
  });

  const referrals = await db
    .select()
    .from(referralSessions)
    .where(eq(referralSessions.referrerUid, user.id))
    .orderBy(desc(referralSessions.inviteeLastSeenAt));

  const nowMs = Date.now();
  const ONLINE_WINDOW_MS = 2 * 60 * 1000; // Active within last 2 minutes or connected over WebSocket

  const friendSummaries = referrals.map((r) => {
    const isSocketOnline = params.liveOnlineUids.has(r.inviteeUid);
    const recentlyActive =
      r.inviteeLastSeenAt && nowMs - new Date(r.inviteeLastSeenAt).getTime() <= ONLINE_WINDOW_MS;
    const onlineNow = isSocketOnline || Boolean(recentlyActive);
    const verifiedActive =
      onlineNow || (r.inviteeOnlineSeconds || 0) >= REWARD_REQUIREMENTS.minFriendOnlineSeconds;
    return {
      id: r.id,
      inviteeName: r.inviteeName,
      onlineNow,
      verifiedActive,
      onlineSeconds: r.inviteeOnlineSeconds || 0,
      lastSeenAt: r.inviteeLastSeenAt ? new Date(r.inviteeLastSeenAt).toISOString() : null,
    };
  });

  const onlineNowFriendsCount = friendSummaries.filter((f) => f.onlineNow).length;
  const verifiedFriendsCount = friendSummaries.filter((f) => f.verifiedActive).length;
  const hasEnoughFriends = verifiedFriendsCount >= REWARD_REQUIREMENTS.minActiveFriends;
  const hasFiveStarFeedback =
    (user.feedbackRating ?? 0) === REWARD_REQUIREMENTS.requiredStarRating &&
    Boolean(user.feedbackComment && user.feedbackComment.trim().length >= 6);
  const onlineSeconds = user.totalOnlineSeconds || 0;
  const hasTwentyMinutesOnline = onlineSeconds >= REWARD_REQUIREMENTS.minOnlineSeconds;
  const alreadyClaimed = Boolean(user.rewardClaimedAt);
  const eligibleToClaim =
    !alreadyClaimed && hasEnoughFriends && hasFiveStarFeedback && hasTwentyMinutesOnline;

  return {
    referralCode: user.referralCode,
    onlineSeconds,
    requiredOnlineSeconds: REWARD_REQUIREMENTS.minOnlineSeconds,
    hasTwentyMinutesOnline,
    feedbackRating: user.feedbackRating ?? null,
    feedbackComment: user.feedbackComment ?? '',
    hasFiveStarFeedback,
    invitedFriendsCount: friendSummaries.length,
    onlineNowFriendsCount,
    verifiedFriendsCount,
    minRequiredFriends: REWARD_REQUIREMENTS.minActiveFriends,
    targetFriends: REWARD_REQUIREMENTS.targetFriends,
    hasEnoughFriends,
    friends: friendSummaries,
    eligibleToClaim,
    alreadyClaimed,
    rewardClaimedAt: user.rewardClaimedAt ? new Date(user.rewardClaimedAt).toISOString() : null,
    rewardExpiresAt: user.rewardExpiresAt ? new Date(user.rewardExpiresAt).toISOString() : null,
    bonusCredits: user.bonusCredits || 0,
    totalPlatformOnlineCount: Math.max(1, params.liveOnlineUids.size),
  };
}

export async function claimVerifiedReward(params: {
  uid: string;
  email: string;
  displayName?: string;
  liveOnlineUids: Set<string>;
}) {
  const status = await getRewardStatusForUser(params);
  if (status.alreadyClaimed) {
    throw new Error('You have already claimed your Community Pioneer Reward.');
  }
  if (!status.hasEnoughFriends) {
    throw new Error(
      `Need at least ${REWARD_REQUIREMENTS.minActiveFriends} verified invited friends online (${status.verifiedFriendsCount}/${REWARD_REQUIREMENTS.minActiveFriends} verified).`
    );
  }
  if (!status.hasFiveStarFeedback) {
    throw new Error('Please submit your 5-star feedback review before claiming the reward.');
  }
  if (!status.hasTwentyMinutesOnline) {
    const remainingMin = Math.ceil(
      (REWARD_REQUIREMENTS.minOnlineSeconds - status.onlineSeconds) / 60
    );
    throw new Error(
      `You need ${remainingMin} more minute(s) of verified active time online (20 minutes required).`
    );
  }

  const now = new Date();
  const expiresAt = new Date(
    now.getTime() + REWARD_REQUIREMENTS.rewardPassDays * 24 * 60 * 60 * 1000
  );

  await db
    .update(users)
    .set({
      rewardClaimedAt: now,
      rewardExpiresAt: expiresAt,
      bonusCredits: sql`${users.bonusCredits} + ${REWARD_REQUIREMENTS.rewardBonusCredits}`,
      updatedAt: now,
    })
    .where(eq(users.id, params.uid));

  return {
    ok: true,
    rewardTitle: '7-Day APEXNOVA Pro Pass + 500 Bonus Credits',
    rewardClaimedAt: now.toISOString(),
    rewardExpiresAt: expiresAt.toISOString(),
    bonusCreditsAwarded: REWARD_REQUIREMENTS.rewardBonusCredits,
  };
}

// ============================================================================
// 2. Unified UPI & Crypto Financials Transaction Ledger & Gateway Verification
// ============================================================================
function normalizeTransactionIdentifier(raw: string): string {
  const trimmed = String(raw || '').trim();
  if (/^0x[0-9a-fA-F]{64}$/.test(trimmed)) {
    return trimmed.toLowerCase();
  }
  return trimmed.toUpperCase();
}

export async function recordPaymentTransaction(params: {
  transactionId: string;
  intentId?: string | null;
  orderRef: string;
  buyerUid: string;
  buyerEmail?: string;
  itemId: string;
  itemName: string;
  amountInrPaise: number;
  currency?: string;
  payoutAccountMasked: string;
  paymentMethod?: 'upi' | 'crypto';
  walletAddress?: string | null;
  chainName?: string | null;
  tokenSymbol?: string | null;
  cryptoAmount?: string | null;
  status?: 'completed' | 'pending_owner_confirmation' | 'rejected';
  gatewayStatusNote?: string;
  verifiedBy?: string | null;
  verifiedAt?: Date | null;
}) {
  const normalizedTx = normalizeTransactionIdentifier(params.transactionId);
  const paymentMethod: 'upi' | 'crypto' = params.paymentMethod === 'crypto' ? 'crypto' : 'upi';
  const now = new Date();
  const [row] = await db
    .insert(transactions)
    .values({
      transactionId: normalizedTx,
      intentId: params.intentId ?? null,
      orderRef: params.orderRef,
      buyerUid: params.buyerUid,
      buyerEmail: params.buyerEmail || '',
      itemId: params.itemId,
      itemName: params.itemName,
      amountInrPaise: params.amountInrPaise,
      currency: params.currency || 'INR',
      payoutAccountMasked: params.payoutAccountMasked,
      paymentMethod,
      walletAddress: params.walletAddress ?? null,
      chainName: params.chainName ?? null,
      tokenSymbol: params.tokenSymbol ?? null,
      cryptoAmount: params.cryptoAmount ?? null,
      status: params.status || 'pending_owner_confirmation',
      gatewayStatusNote:
        params.gatewayStatusNote ||
        (paymentMethod === 'crypto'
          ? 'Crypto wallet transaction recorded. Awaiting on-chain / Owner settlement confirmation.'
          : 'UTR recorded via direct UPI 0% fee checkout. Awaiting Owner bank statement settlement confirmation.'),
      verifiedBy: params.verifiedBy ?? null,
      verifiedAt: params.verifiedAt ?? null,
      createdAt: now,
      updatedAt: now,
    })
    .onConflictDoUpdate({
      target: transactions.transactionId,
      set: {
        status: params.status || undefined,
        gatewayStatusNote: params.gatewayStatusNote || undefined,
        verifiedBy: params.verifiedBy ?? undefined,
        verifiedAt: params.verifiedAt ?? undefined,
        updatedAt: now,
      },
    })
    .returning();

  return row;
}

export async function listTransactionsLedger(params: {
  uid: string;
  isOwnerAdmin: boolean;
  statusFilter?: string;
  paymentMethodFilter?: string;
  search?: string;
  limit?: number;
}) {
  const conditions = [];
  if (!params.isOwnerAdmin) {
    conditions.push(eq(transactions.buyerUid, params.uid));
  }
  if (
    params.statusFilter &&
    ['completed', 'pending_owner_confirmation', 'rejected'].includes(params.statusFilter)
  ) {
    conditions.push(eq(transactions.status, params.statusFilter));
  }
  if (
    params.paymentMethodFilter &&
    ['upi', 'crypto'].includes(params.paymentMethodFilter.toLowerCase())
  ) {
    conditions.push(eq(transactions.paymentMethod, params.paymentMethodFilter.toLowerCase()));
  }
  if (params.search && params.search.trim().length > 0) {
    const q = `%${params.search.trim()}%`;
    conditions.push(
      or(
        ilike(transactions.transactionId, q),
        ilike(transactions.orderRef, q),
        ilike(transactions.itemName, q),
        ilike(transactions.buyerEmail, q),
        ilike(transactions.walletAddress, q),
        ilike(transactions.chainName, q)
      )
    );
  }

  const rows = await db
    .select()
    .from(transactions)
    .where(conditions.length > 0 ? and(...conditions) : undefined)
    .orderBy(desc(transactions.createdAt))
    .limit(Math.min(100, Math.max(1, params.limit || 50)));

  const completedRows = rows.filter((r) => r.status === 'completed');
  const pendingRows = rows.filter((r) => r.status === 'pending_owner_confirmation');
  const completedTotalPaise = completedRows.reduce((sum, r) => sum + r.amountInrPaise, 0);
  const pendingTotalPaise = pendingRows.reduce((sum, r) => sum + r.amountInrPaise, 0);
  const upiCount = rows.filter((r) => (r.paymentMethod || 'upi') === 'upi').length;
  const cryptoCount = rows.filter((r) => r.paymentMethod === 'crypto').length;

  return {
    transactions: rows.map((r) => ({
      id: r.id,
      transactionId: r.transactionId,
      orderRef: r.orderRef,
      buyerUid: r.buyerUid,
      buyerEmail: r.buyerEmail,
      itemId: r.itemId,
      itemName: r.itemName,
      amountInrPaise: r.amountInrPaise,
      amountInrRupees: (r.amountInrPaise / 100).toFixed(2),
      currency: r.currency,
      payoutAccountMasked: r.payoutAccountMasked,
      paymentMethod: (r.paymentMethod === 'crypto' ? 'crypto' : 'upi') as 'upi' | 'crypto',
      walletAddress: r.walletAddress ?? null,
      chainName: r.chainName ?? null,
      tokenSymbol: r.tokenSymbol ?? null,
      cryptoAmount: r.cryptoAmount ?? null,
      status: r.status,
      gatewayStatusNote: r.gatewayStatusNote,
      verifiedBy: r.verifiedBy,
      verifiedAt: r.verifiedAt ? new Date(r.verifiedAt).toISOString() : null,
      createdAt: new Date(r.createdAt).toISOString(),
    })),
    summary: {
      totalCount: rows.length,
      completedCount: completedRows.length,
      pendingCount: pendingRows.length,
      upiCount,
      cryptoCount,
      completedTotalPaise,
      completedTotalInr: (completedTotalPaise / 100).toFixed(2),
      pendingTotalPaise,
      pendingTotalInr: (pendingTotalPaise / 100).toFixed(2),
    },
  };
}

export async function findTransactionByIdOrOrderRef(queryId: string) {
  const normalized = normalizeTransactionIdentifier(queryId);
  const upper = queryId.trim().toUpperCase();
  const [row] = await db
    .select()
    .from(transactions)
    .where(
      or(
        eq(transactions.transactionId, normalized),
        eq(transactions.orderRef, upper),
        ilike(transactions.transactionId, queryId.trim())
      )
    )
    .limit(1);
  return row ?? null;
}

export async function ownerConfirmTransactionStatus(params: {
  transactionId: string;
  status: 'completed' | 'rejected';
  ownerEmail: string;
  note?: string;
  fallbackAmountInrPaise?: number;
  fallbackItemName?: string;
  fallbackOrderRef?: string;
  fallbackBuyerUid?: string;
  payoutAccountMasked: string;
  paymentMethod?: 'upi' | 'crypto';
}) {
  const normalized = normalizeTransactionIdentifier(params.transactionId);
  const isCryptoHash = /^0x[0-9a-f]{64}$/.test(normalized);
  const existing = await findTransactionByIdOrOrderRef(normalized);
  const now = new Date();
  const effectiveMethod: 'upi' | 'crypto' =
    existing?.paymentMethod === 'crypto' || params.paymentMethod === 'crypto' || isCryptoHash
      ? 'crypto'
      : 'upi';
  const note =
    params.note?.trim() ||
    (params.status === 'completed'
      ? effectiveMethod === 'crypto'
        ? 'Confirmed settled 100% into Owner Web3 crypto wallet.'
        : 'Confirmed settled 100% into Owner UPI bank account.'
      : 'Rejected by Owner after settlement reconciliation.');

  if (existing) {
    const [updated] = await db
      .update(transactions)
      .set({
        status: params.status,
        gatewayStatusNote: note,
        verifiedBy: params.ownerEmail,
        verifiedAt: now,
        updatedAt: now,
      })
      .where(eq(transactions.id, existing.id))
      .returning();
    return updated;
  }

  // Allow Owner to log a direct verified UTR or crypto tx hash into the ledger if not yet recorded
  const [inserted] = await db
    .insert(transactions)
    .values({
      transactionId: normalized,
      orderRef:
        params.fallbackOrderRef ||
        `APX-${effectiveMethod === 'crypto' ? 'WEB3' : 'MANUAL'}-${Date.now().toString(36).toUpperCase()}`,
      buyerUid: params.fallbackBuyerUid || (effectiveMethod === 'crypto' ? 'direct-crypto-buyer' : 'direct-upi-buyer'),
      buyerEmail: '',
      itemId: effectiveMethod === 'crypto' ? 'direct-crypto-settlement' : 'direct-upi-settlement',
      itemName:
        params.fallbackItemName ||
        (effectiveMethod === 'crypto' ? 'Direct Crypto Wallet Settlement' : 'Direct UPI Settlement'),
      amountInrPaise: Math.max(100, params.fallbackAmountInrPaise || 0),
      currency: 'INR',
      payoutAccountMasked: params.payoutAccountMasked,
      paymentMethod: effectiveMethod,
      status: params.status,
      gatewayStatusNote: note,
      verifiedBy: params.ownerEmail,
      verifiedAt: now,
      createdAt: now,
      updatedAt: now,
    })
    .returning();
  return inserted;
}

// ============================================================================
// 3. Public Shared Chats & Prompts Showcase
// ============================================================================
export async function listSharedShowcase(params: {
  kind?: string;
  category?: string;
  search?: string;
  limit?: number;
}) {
  const conditions = [];
  if (params.kind === 'prompt' || params.kind === 'chat') {
    conditions.push(eq(sharedShowcase.kind, params.kind));
  }
  if (params.category && params.category !== 'All') {
    conditions.push(eq(sharedShowcase.category, params.category));
  }
  if (params.search && params.search.trim().length > 0) {
    const q = `%${params.search.trim()}%`;
    conditions.push(
      or(
        ilike(sharedShowcase.title, q),
        ilike(sharedShowcase.description, q),
        ilike(sharedShowcase.promptText, q),
        ilike(sharedShowcase.authorName, q)
      )
    );
  }

  const rows = await db
    .select()
    .from(sharedShowcase)
    .where(conditions.length > 0 ? and(...conditions) : undefined)
    .orderBy(desc(sharedShowcase.likesCount), desc(sharedShowcase.createdAt))
    .limit(Math.min(60, Math.max(1, params.limit || 40)));

  return rows;
}

export async function createSharedShowcaseEntry(params: {
  kind: 'prompt' | 'chat';
  title: string;
  description?: string;
  category?: string;
  promptText?: string;
  messages?: Array<{ role: 'user' | 'assistant'; content: string }>;
  authorUid: string;
  authorName: string;
}) {
  const title = params.title.trim().slice(0, 140);
  if (title.length < 3) {
    throw new Error('Title must be at least 3 characters.');
  }
  const description = (params.description || '').trim().slice(0, 400);
  const category = (params.category || 'General').trim().slice(0, 40);

  if (params.kind === 'prompt') {
    const promptText = (params.promptText || '').trim().slice(0, 4000);
    if (promptText.length < 6) {
      throw new Error('Prompt text must be at least 6 characters.');
    }
    const [created] = await db
      .insert(sharedShowcase)
      .values({
        kind: 'prompt',
        title,
        description,
        category,
        promptText,
        messagesJson: null,
        authorUid: params.authorUid,
        authorName: params.authorName.slice(0, 60),
      })
      .returning();
    return created;
  }

  const safeMessages = (params.messages || [])
    .filter((m) => (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string' && m.content.trim())
    .slice(0, 40)
    .map((m) => ({ role: m.role, content: m.content.trim().slice(0, 4000) }));

  if (safeMessages.length === 0) {
    throw new Error('At least one message is required to publish a shared chat.');
  }

  const [created] = await db
    .insert(sharedShowcase)
    .values({
      kind: 'chat',
      title,
      description,
      category,
      promptText: safeMessages.find((m) => m.role === 'user')?.content.slice(0, 500) || null,
      messagesJson: safeMessages,
      authorUid: params.authorUid,
      authorName: params.authorName.slice(0, 60),
    })
    .returning();
  return created;
}

export async function toggleLikeShowcaseEntry(id: string, userUid: string) {
  const [existing] = await db
    .select()
    .from(sharedShowcase)
    .where(eq(sharedShowcase.id, id))
    .limit(1);
  if (!existing) return null;

  const likedBy = Array.isArray(existing.likedByUids) ? [...existing.likedByUids] : [];
  const idx = likedBy.indexOf(userUid);
  let liked = false;
  if (idx >= 0) {
    likedBy.splice(idx, 1);
    liked = false;
  } else {
    likedBy.push(userUid);
    liked = true;
  }

  const [updated] = await db
    .update(sharedShowcase)
    .set({
      likedByUids: likedBy,
      likesCount: likedBy.length,
    })
    .where(eq(sharedShowcase.id, id))
    .returning();

  return { item: updated, liked };
}

export async function deleteShowcaseEntry(id: string, actorUid: string, isOwnerAdmin: boolean) {
  const [existing] = await db
    .select()
    .from(sharedShowcase)
    .where(eq(sharedShowcase.id, id))
    .limit(1);
  if (!existing) return { ok: false as const, status: 404, error: 'Shared item not found.' };
  if (existing.authorUid !== actorUid && !isOwnerAdmin) {
    return { ok: false as const, status: 403, error: 'You can only delete your own shared items.' };
  }
  await db.delete(sharedShowcase).where(eq(sharedShowcase.id, id));
  return { ok: true as const };
}

// ============================================================================
// 4. Multiplayer Owner-Only Announcements Channel
// ============================================================================
export async function listAnnouncements(limit = 40) {
  return db
    .select()
    .from(announcements)
    .orderBy(desc(announcements.pinned), desc(announcements.createdAt))
    .limit(Math.min(60, Math.max(1, limit)));
}

export async function createAnnouncement(params: {
  title: string;
  body: string;
  tag?: string;
  pinned?: boolean;
  authorUid: string;
  authorEmail: string;
  authorName?: string;
}) {
  const title = params.title.trim().slice(0, 140);
  const body = params.body.trim().slice(0, 4000);
  if (title.length < 3 || body.length < 4) {
    throw new Error('Announcement title and message are required.');
  }
  const validTags = new Set(['Update', 'Release', 'Event', 'Maintenance']);
  const safeTag = params.tag && validTags.has(params.tag) ? params.tag : 'Update';

  const [created] = await db
    .insert(announcements)
    .values({
      title,
      body,
      tag: safeTag,
      pinned: Boolean(params.pinned),
      authorUid: params.authorUid,
      authorEmail: params.authorEmail,
      authorName: (params.authorName || 'APEXNOVA Founder').slice(0, 60),
    })
    .returning();

  return created;
}

export async function deleteAnnouncement(id: string) {
  const deleted = await db
    .delete(announcements)
    .where(eq(announcements.id, id))
    .returning({ id: announcements.id });
  return deleted.length > 0;
}

// ============================================================================
// 5. Invite-Only Multiplayer Chat Servers (Discord/Slack Style + @apex AI)
// ============================================================================
export async function listUserChatServers(userUid: string) {
  const memberships = await db
    .select({
      server: chatServers,
      role: chatServerMembers.role,
      joinedAt: chatServerMembers.joinedAt,
    })
    .from(chatServerMembers)
    .innerJoin(chatServers, eq(chatServerMembers.serverId, chatServers.id))
    .where(eq(chatServerMembers.userUid, userUid))
    .orderBy(desc(chatServerMembers.joinedAt));

  const results = [];
  for (const m of memberships) {
    const members = await db
      .select()
      .from(chatServerMembers)
      .where(eq(chatServerMembers.serverId, m.server.id));
    results.push({
      ...m.server,
      myRole: m.role,
      memberCount: members.length,
      members: members.map((mem) => ({
        userUid: mem.userUid,
        displayName: mem.displayName,
        role: mem.role,
      })),
    });
  }
  return results;
}

export async function createChatServer(params: {
  name: string;
  description?: string;
  iconEmoji?: string;
  ownerUid: string;
  ownerName: string;
  aiCoHostEnabled?: boolean;
}) {
  const name = params.name.trim().slice(0, 64);
  if (name.length < 2) {
    throw new Error('Server name must be at least 2 characters.');
  }
  const description = (params.description || '').trim().slice(0, 240);
  const iconEmoji = (params.iconEmoji || '🚀').trim().slice(0, 8);
  const inviteCode = generateShortCode('SRV-', 3);

  const [server] = await db
    .insert(chatServers)
    .values({
      name,
      description,
      iconEmoji,
      inviteCode,
      ownerUid: params.ownerUid,
      ownerName: params.ownerName.slice(0, 60),
      aiCoHostEnabled: params.aiCoHostEnabled !== false,
    })
    .returning();

  await db.insert(chatServerMembers).values({
    serverId: server.id,
    userUid: params.ownerUid,
    displayName: params.ownerName.slice(0, 60),
    role: 'owner',
  });

  await db.insert(chatServerMessages).values({
    serverId: server.id,
    senderUid: 'system',
    senderName: 'APEXNOVA Server',
    senderKind: 'system',
    content: `Welcome to ${server.name}! Share invite code ${server.inviteCode} with friends to chat live. Mention @apex anytime to summon ApexNova AI into the conversation.`,
  });

  return server;
}

export async function joinChatServerByInviteCode(params: {
  inviteCode: string;
  userUid: string;
  displayName: string;
}) {
  const code = params.inviteCode.trim().toUpperCase();
  const [server] = await db
    .select()
    .from(chatServers)
    .where(eq(chatServers.inviteCode, code))
    .limit(1);

  if (!server) {
    throw new Error('No chat server found with that invite code.');
  }

  const existing = await db
    .select()
    .from(chatServerMembers)
    .where(
      and(
        eq(chatServerMembers.serverId, server.id),
        eq(chatServerMembers.userUid, params.userUid)
      )
    )
    .limit(1);

  if (existing.length === 0) {
    await db.insert(chatServerMembers).values({
      serverId: server.id,
      userUid: params.userUid,
      displayName: params.displayName.slice(0, 60),
      role: 'member',
    });

    await db.insert(chatServerMessages).values({
      serverId: server.id,
      senderUid: 'system',
      senderName: 'APEXNOVA Server',
      senderKind: 'system',
      content: `${params.displayName.slice(0, 60)} joined the server.`,
    });
  }

  return server;
}

export async function isChatServerMember(serverId: string, userUid: string): Promise<boolean> {
  const [row] = await db
    .select({ id: chatServerMembers.id })
    .from(chatServerMembers)
    .where(
      and(
        eq(chatServerMembers.serverId, serverId),
        eq(chatServerMembers.userUid, userUid)
      )
    )
    .limit(1);
  return Boolean(row);
}

export async function getChatServerById(serverId: string) {
  const [server] = await db
    .select()
    .from(chatServers)
    .where(eq(chatServers.id, serverId))
    .limit(1);
  return server ?? null;
}

export async function listChatServerMemberUids(serverId: string): Promise<string[]> {
  const rows = await db
    .select({ userUid: chatServerMembers.userUid })
    .from(chatServerMembers)
    .where(eq(chatServerMembers.serverId, serverId));
  return rows.map((r) => r.userUid);
}

export async function listChatServerMembers(serverId: string): Promise<
  Array<{ uid: string; displayName: string; role: string; joinedAt: number }>
> {
  const rows = await db
    .select({
      uid: chatServerMembers.userUid,
      displayName: chatServerMembers.displayName,
      role: chatServerMembers.role,
      joinedAt: chatServerMembers.joinedAt,
    })
    .from(chatServerMembers)
    .where(eq(chatServerMembers.serverId, serverId));
  return rows.map((r) => ({
    uid: r.uid,
    displayName: r.displayName || 'Member',
    role: r.role || 'member',
    joinedAt: r.joinedAt ? new Date(r.joinedAt).getTime() : Date.now(),
  }));
}

export async function listChatServerMessages(serverId: string, limit = 80) {
  const rows = await db
    .select()
    .from(chatServerMessages)
    .where(eq(chatServerMessages.serverId, serverId))
    .orderBy(desc(chatServerMessages.createdAt))
    .limit(Math.min(120, Math.max(1, limit)));

  return rows.reverse();
}

export async function addChatServerMessage(params: {
  serverId: string;
  senderUid: string;
  senderName: string;
  senderUsername?: string;
  senderKind: 'user' | 'ai' | 'system';
  content: string;
  mediaUrl?: string | null;
  mediaType?: 'image' | 'video' | 'audio' | 'file' | 'sticker' | 'gif' | null;
  mediaName?: string | null;
  mediaSizeBytes?: number | null;
  replyToMessageId?: string | null;
  replyToPreview?: string | null;
  stickerPayload?: string | null;
}) {
  const content = params.content.trim().slice(0, 4000);
  const hasMedia = Boolean(params.mediaUrl && params.mediaUrl.trim());
  const hasSticker = Boolean(params.stickerPayload && params.stickerPayload.trim());
  if (!content && !hasMedia && !hasSticker) {
    throw new Error('Message, media attachment, or sticker is required.');
  }
  let resolvedUsername = (params.senderUsername || '').trim().toLowerCase().replace(/^@+/, '');
  if (!resolvedUsername && params.senderKind === 'user' && params.senderUid) {
    const [u] = await db
      .select({ username: users.username })
      .from(users)
      .where(eq(users.id, params.senderUid))
      .limit(1);
    resolvedUsername = u?.username || '';
  }

  const [msg] = await db
    .insert(chatServerMessages)
    .values({
      serverId: params.serverId,
      senderUid: params.senderUid,
      senderName: params.senderName.slice(0, 60),
      senderUsername: resolvedUsername.slice(0, 32),
      senderKind: params.senderKind,
      content:
        content ||
        (hasSticker
          ? 'Sent a sticker'
          : params.mediaName
          ? `Shared ${params.mediaName}`
          : 'Shared media'),
      mediaUrl: params.mediaUrl ? params.mediaUrl.trim().slice(0, 2000) : null,
      mediaType: params.mediaType ?? null,
      mediaName: params.mediaName ? params.mediaName.trim().slice(0, 180) : null,
      mediaSizeBytes:
        typeof params.mediaSizeBytes === 'number' && Number.isFinite(params.mediaSizeBytes)
          ? Math.max(0, Math.round(params.mediaSizeBytes))
          : null,
      replyToMessageId: params.replyToMessageId ? params.replyToMessageId.trim().slice(0, 80) : null,
      replyToPreview: params.replyToPreview ? params.replyToPreview.trim().slice(0, 160) : null,
      stickerPayload: params.stickerPayload ? params.stickerPayload.trim().slice(0, 1000) : null,
    })
    .returning();

  return msg;
}

export async function deleteChatServerMessage(params: {
  serverId: string;
  messageId: string;
  actorUid: string;
  isOwnerAdmin?: boolean;
}): Promise<{ deleted: boolean; error?: string; statusCode?: number }> {
  const [msg] = await db
    .select()
    .from(chatServerMessages)
    .where(
      and(
        eq(chatServerMessages.id, params.messageId),
        eq(chatServerMessages.serverId, params.serverId)
      )
    )
    .limit(1);

  if (!msg) {
    return { deleted: false, error: 'Message not found.', statusCode: 404 };
  }

  const [membership] = await db
    .select()
    .from(chatServerMembers)
    .where(
      and(
        eq(chatServerMembers.serverId, params.serverId),
        eq(chatServerMembers.userUid, params.actorUid)
      )
    )
    .limit(1);

  if (!membership && !params.isOwnerAdmin) {
    return { deleted: false, error: 'You are not a member of this chat.', statusCode: 403 };
  }

  const isSender = msg.senderUid === params.actorUid;
  const isGroupModerator = membership?.role === 'owner' || membership?.role === 'admin';
  if (!isSender && !isGroupModerator && !params.isOwnerAdmin) {
    return { deleted: false, error: 'You can only delete your own messages unless you are a group admin.', statusCode: 403 };
  }

  await db
    .delete(chatServerMessages)
    .where(and(eq(chatServerMessages.id, params.messageId), eq(chatServerMessages.serverId, params.serverId)));

  return { deleted: true };
}

export async function updateChatServerDetails(params: {
  serverId: string;
  actorUid: string;
  name?: string;
  description?: string;
  iconEmoji?: string;
}) {
  const [server] = await db
    .select()
    .from(chatServers)
    .where(eq(chatServers.id, params.serverId))
    .limit(1);
  if (!server) {
    const err = new Error('Group not found.') as Error & { statusCode?: number };
    err.statusCode = 404;
    throw err;
  }
  if (server.isDirectMessage) {
    const err = new Error('Direct messages cannot be renamed like groups.') as Error & { statusCode?: number };
    err.statusCode = 400;
    throw err;
  }
  const [membership] = await db
    .select()
    .from(chatServerMembers)
    .where(
      and(
        eq(chatServerMembers.serverId, params.serverId),
        eq(chatServerMembers.userUid, params.actorUid)
      )
    )
    .limit(1);
  if (!membership || (membership.role !== 'owner' && membership.role !== 'admin')) {
    const err = new Error('Only group owners or admins can edit group details.') as Error & { statusCode?: number };
    err.statusCode = 403;
    throw err;
  }

  const patch: Partial<typeof chatServers.$inferInsert> = {};
  if (typeof params.name === 'string') {
    const cleaned = params.name.trim().slice(0, 64);
    if (cleaned.length < 2) {
      const err = new Error('Group name must be at least 2 characters.') as Error & { statusCode?: number };
      err.statusCode = 400;
      throw err;
    }
    patch.name = cleaned;
  }
  if (typeof params.description === 'string') {
    patch.description = params.description.trim().slice(0, 240);
  }
  if (typeof params.iconEmoji === 'string' && params.iconEmoji.trim()) {
    patch.iconEmoji = params.iconEmoji.trim().slice(0, 8);
  }

  if (Object.keys(patch).length === 0) return server;

  const [updated] = await db
    .update(chatServers)
    .set(patch)
    .where(eq(chatServers.id, params.serverId))
    .returning();
  return updated;
}

export async function addChatServerMember(params: {
  serverId: string;
  actorUid: string;
  targetUid: string;
}) {
  const [server] = await db
    .select()
    .from(chatServers)
    .where(eq(chatServers.id, params.serverId))
    .limit(1);
  if (!server || server.isDirectMessage) {
    const err = new Error('Cannot add members to this room.') as Error & { statusCode?: number };
    err.statusCode = 400;
    throw err;
  }
  const [actorMem] = await db
    .select()
    .from(chatServerMembers)
    .where(
      and(
        eq(chatServerMembers.serverId, params.serverId),
        eq(chatServerMembers.userUid, params.actorUid)
      )
    )
    .limit(1);
  if (!actorMem || (actorMem.role !== 'owner' && actorMem.role !== 'admin')) {
    const err = new Error('Only group owners or admins can add members.') as Error & { statusCode?: number };
    err.statusCode = 403;
    throw err;
  }
  const [targetUser] = await db
    .select()
    .from(users)
    .where(eq(users.id, params.targetUid))
    .limit(1);
  if (!targetUser) {
    const err = new Error('Selected user was not found.') as Error & { statusCode?: number };
    err.statusCode = 404;
    throw err;
  }
  const [existing] = await db
    .select()
    .from(chatServerMembers)
    .where(
      and(
        eq(chatServerMembers.serverId, params.serverId),
        eq(chatServerMembers.userUid, params.targetUid)
      )
    )
    .limit(1);
  if (!existing) {
    await db.insert(chatServerMembers).values({
      serverId: params.serverId,
      userUid: targetUser.id,
      displayName: targetUser.displayName.slice(0, 60),
      role: 'member',
    });
    await db.insert(chatServerMessages).values({
      serverId: params.serverId,
      senderUid: 'system',
      senderName: 'APEXNOVA Server',
      senderKind: 'system',
      content: `${targetUser.displayName.slice(0, 60)} was added to the group.`,
    });
  }
  return { userUid: targetUser.id, displayName: targetUser.displayName, role: existing?.role || 'member' };
}

export async function updateChatServerMemberRole(params: {
  serverId: string;
  actorUid: string;
  targetUid: string;
  role: 'admin' | 'member';
}) {
  const [actorMem] = await db
    .select()
    .from(chatServerMembers)
    .where(
      and(
        eq(chatServerMembers.serverId, params.serverId),
        eq(chatServerMembers.userUid, params.actorUid)
      )
    )
    .limit(1);
  if (!actorMem || actorMem.role !== 'owner') {
    const err = new Error('Only the group owner can promote or demote admins.') as Error & { statusCode?: number };
    err.statusCode = 403;
    throw err;
  }
  if (params.actorUid === params.targetUid) {
    const err = new Error('Cannot change your own owner role.') as Error & { statusCode?: number };
    err.statusCode = 400;
    throw err;
  }
  const [updated] = await db
    .update(chatServerMembers)
    .set({ role: params.role })
    .where(
      and(
        eq(chatServerMembers.serverId, params.serverId),
        eq(chatServerMembers.userUid, params.targetUid)
      )
    )
    .returning();
  if (!updated) {
    const err = new Error('Member not found in this group.') as Error & { statusCode?: number };
    err.statusCode = 404;
    throw err;
  }
  return updated;
}

export async function removeOrLeaveChatServerMember(params: {
  serverId: string;
  actorUid: string;
  targetUid: string;
}) {
  const [server] = await db
    .select()
    .from(chatServers)
    .where(eq(chatServers.id, params.serverId))
    .limit(1);
  if (!server) {
    const err = new Error('Group not found.') as Error & { statusCode?: number };
    err.statusCode = 404;
    throw err;
  }
  const [actorMem] = await db
    .select()
    .from(chatServerMembers)
    .where(
      and(
        eq(chatServerMembers.serverId, params.serverId),
        eq(chatServerMembers.userUid, params.actorUid)
      )
    )
    .limit(1);
  if (!actorMem) {
    const err = new Error('You are not a member of this group.') as Error & { statusCode?: number };
    err.statusCode = 403;
    throw err;
  }

  const isSelfLeave = params.actorUid === params.targetUid;
  if (!isSelfLeave) {
    if (server.isDirectMessage) {
      const err = new Error('Cannot remove someone from a 1:1 DM. Use Block instead.') as Error & { statusCode?: number };
      err.statusCode = 400;
      throw err;
    }
    if (actorMem.role !== 'owner' && actorMem.role !== 'admin') {
      const err = new Error('Only group owners or admins can remove members.') as Error & { statusCode?: number };
      err.statusCode = 403;
      throw err;
    }
    const [targetMem] = await db
      .select()
      .from(chatServerMembers)
      .where(
        and(
          eq(chatServerMembers.serverId, params.serverId),
          eq(chatServerMembers.userUid, params.targetUid)
        )
      )
      .limit(1);
    if (!targetMem) {
      const err = new Error('Member not found.') as Error & { statusCode?: number };
      err.statusCode = 404;
      throw err;
    }
    if (targetMem.role === 'owner' || (targetMem.role === 'admin' && actorMem.role !== 'owner')) {
      const err = new Error('You do not have permission to remove this member.') as Error & { statusCode?: number };
      err.statusCode = 403;
      throw err;
    }
  }

  const [removed] = await db
    .delete(chatServerMembers)
    .where(
      and(
        eq(chatServerMembers.serverId, params.serverId),
        eq(chatServerMembers.userUid, params.targetUid)
      )
    )
    .returning();

  if (removed) {
    // If owner left a group, promote next remaining member to owner
    if (removed.role === 'owner' && !server.isDirectMessage) {
      const remaining = await db
        .select()
        .from(chatServerMembers)
        .where(eq(chatServerMembers.serverId, params.serverId));
      const nextOwner = remaining.find((m) => m.role === 'admin') || remaining[0];
      if (nextOwner) {
        await db
          .update(chatServerMembers)
          .set({ role: 'owner' })
          .where(eq(chatServerMembers.id, nextOwner.id));
        await db
          .update(chatServers)
          .set({ ownerUid: nextOwner.userUid, ownerName: nextOwner.displayName })
          .where(eq(chatServers.id, params.serverId));
      }
    }

    await db.insert(chatServerMessages).values({
      serverId: params.serverId,
      senderUid: 'system',
      senderName: 'APEXNOVA Server',
      senderKind: 'system',
      content: isSelfLeave
        ? `${removed.displayName} left the group.`
        : `${removed.displayName} was removed from the group.`,
    });
  }

  return { removed: Boolean(removed), selfLeft: isSelfLeave };
}

export async function areUsersFriends(uidA: string, uidB: string): Promise<boolean> {
  if (!uidA || !uidB || uidA === uidB) return false;
  const [rel] = await db
    .select({ id: friendships.id })
    .from(friendships)
    .where(
      and(
        eq(friendships.status, 'accepted'),
        or(
          and(eq(friendships.requesterUid, uidA), eq(friendships.addresseeUid, uidB)),
          and(eq(friendships.requesterUid, uidB), eq(friendships.addresseeUid, uidA))
        )
      )
    )
    .limit(1);
  return Boolean(rel);
}

// ============================================================================
// 6. Creator Publishing Hub & Infinite Channels (YouTube + Prompts/Games/Media)
// ============================================================================
const OFFICIAL_FOUNDER_EMAIL = 'khamesravansh@gmail.com';
const OFFICIAL_CHANNEL_HANDLE = 'apexnovacreator';

function sanitizeChannelHandle(raw: string, fallbackName: string): string {
  const base = (raw || fallbackName || 'creator')
    .toLowerCase()
    .replace(/^@+/, '')
    .replace(/[^a-z0-9_]/g, '')
    .slice(0, 28);
  return base.length >= 3 ? base : `creator_${crypto.randomBytes(2).toString('hex')}`;
}

let channelSchemaReady = false;
async function ensureCreatorChannelSchema() {
  if (channelSchemaReady) return;
  try {
    const existingCols = await db.execute(sql`
      SELECT column_name
      FROM information_schema.columns
      WHERE table_schema = 'public'
        AND table_name = 'creator_channels'
        AND column_name IN ('icon_url', 'banner_url')
    `);
    const colRows = Array.isArray((existingCols as { rows?: Array<{ column_name?: string }> })?.rows)
      ? (existingCols as { rows: Array<{ column_name?: string }> }).rows
      : [];
    const colSet = new Set(colRows.map((r) => String(r.column_name || '')));
    if (colSet.has('icon_url') && colSet.has('banner_url')) {
      channelSchemaReady = true;
      return;
    }
    if (!colSet.has('icon_url')) {
      await db.execute(sql`ALTER TABLE creator_channels ADD COLUMN IF NOT EXISTS icon_url TEXT`);
    }
    if (!colSet.has('banner_url')) {
      await db.execute(sql`ALTER TABLE creator_channels ADD COLUMN IF NOT EXISTS banner_url TEXT`);
    }
    channelSchemaReady = true;
  } catch (err) {
    console.warn('[CreatorChannels] Schema migration note:', err instanceof Error ? err.message : String(err));
  }
}

function sanitizeChannelMediaUrl(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (
    trimmed.startsWith('https://') ||
    trimmed.startsWith('http://') ||
    trimmed.startsWith('/') ||
    /^data:image\/(?:png|jpeg|jpg|webp|gif);base64,/i.test(trimmed)
  ) {
    return trimmed.slice(0, 350_000);
  }
  return null;
}

export async function ensureOfficialCreatorChannel() {
  await ensureCreatorChannelSchema();
  const [existing] = await db
    .select()
    .from(creatorChannels)
    .where(eq(creatorChannels.handle, OFFICIAL_CHANNEL_HANDLE))
    .limit(1);

  if (existing) {
    return existing;
  }

  const [created] = await db
    .insert(creatorChannels)
    .values({
      ownerUid: 'owner-apexnova-creator',
      ownerEmail: OFFICIAL_FOUNDER_EMAIL,
      name: 'APEXNOVA Creator',
      handle: OFFICIAL_CHANNEL_HANDLE,
      bio: 'Official Founder Channel of ApexNova AI — publishing launches, AI breakthroughs, tutorials, playable games, cinematic videos, and community spotlights.',
      avatarEmoji: '⚡',
      bannerGradient: 'from-blue-600 via-cyan-500 to-violet-600',
      category: 'Official & AI Launches',
      isOfficial: true,
      followersCount: 1,
    })
    .onConflictDoNothing()
    .returning();

  if (created) return created;
  const [refetched] = await db
    .select()
    .from(creatorChannels)
    .where(eq(creatorChannels.handle, OFFICIAL_CHANNEL_HANDLE))
    .limit(1);
  return refetched;
}

export async function listCreatorChannels(params: {
  ownerUid?: string;
  ownerEmail?: string;
  search?: string;
  viewerUid?: string | null;
  limit?: number;
}) {
  await ensureOfficialCreatorChannel();

  const conditions = [];
  if (params.ownerUid) {
    if (params.ownerEmail && params.ownerEmail.trim().toLowerCase() === OFFICIAL_FOUNDER_EMAIL) {
      conditions.push(
        or(
          eq(creatorChannels.ownerUid, params.ownerUid),
          eq(creatorChannels.ownerEmail, OFFICIAL_FOUNDER_EMAIL)
        )
      );
    } else {
      conditions.push(eq(creatorChannels.ownerUid, params.ownerUid));
    }
  }
  if (params.search && params.search.trim()) {
    const q = `%${params.search.trim()}%`;
    conditions.push(
      or(
        ilike(creatorChannels.name, q),
        ilike(creatorChannels.handle, q),
        ilike(creatorChannels.bio, q),
        ilike(creatorChannels.category, q)
      )
    );
  }

  const rows = await db
    .select()
    .from(creatorChannels)
    .where(conditions.length > 0 ? and(...conditions) : undefined)
    .orderBy(desc(creatorChannels.isOfficial), desc(creatorChannels.followersCount), desc(creatorChannels.createdAt))
    .limit(Math.min(100, Math.max(1, params.limit || 60)));

  let followedSet = new Set<string>();
  if (params.viewerUid) {
    const followed = await db
      .select({ channelId: channelFollowers.channelId })
      .from(channelFollowers)
      .where(eq(channelFollowers.followerUid, params.viewerUid));
    followedSet = new Set(followed.map((f) => f.channelId));
  }

  // Count published creations per channel
  const creationCounts = await db
    .select({
      channelId: publishedCreations.channelId,
      count: sql<number>`count(*)::int`,
    })
    .from(publishedCreations)
    .groupBy(publishedCreations.channelId);

  const countMap = new Map<string, number>();
  for (const c of creationCounts) {
    countMap.set(c.channelId, Number(c.count) || 0);
  }

  return rows.map((ch) => ({
    ...ch,
    isFollowing: followedSet.has(ch.id),
    creationsCount: countMap.get(ch.id) || 0,
  }));
}

export async function createCreatorChannel(params: {
  ownerUid: string;
  ownerEmail: string;
  name: string;
  handle?: string;
  bio?: string;
  avatarEmoji?: string;
  iconUrl?: string | null;
  avatarUrl?: string | null;
  bannerUrl?: string | null;
  bannerGradient?: string;
  category?: string;
}) {
  await ensureCreatorChannelSchema();
  const name = params.name.trim().slice(0, 64);
  if (name.length < 2) {
    throw new Error('Channel name must be at least 2 characters.');
  }
  let handle = sanitizeChannelHandle(params.handle || '', name);

  // Ensure handle uniqueness by appending short suffix if taken (so users can create infinite channels!)
  const existing = await db
    .select({ id: creatorChannels.id })
    .from(creatorChannels)
    .where(eq(creatorChannels.handle, handle))
    .limit(1);
  if (existing.length > 0) {
    handle = `${handle.slice(0, 22)}_${crypto.randomBytes(2).toString('hex')}`;
  }

  const isOfficial = params.ownerEmail.trim().toLowerCase() === OFFICIAL_FOUNDER_EMAIL;
  const [created] = await db
    .insert(creatorChannels)
    .values({
      ownerUid: params.ownerUid,
      ownerEmail: params.ownerEmail.trim().toLowerCase(),
      name,
      handle,
      bio: (params.bio || '').trim().slice(0, 400),
      avatarEmoji: (params.avatarEmoji || '🚀').trim().slice(0, 8),
      iconUrl: sanitizeChannelMediaUrl(params.iconUrl),
      avatarUrl: sanitizeChannelMediaUrl(params.avatarUrl),
      bannerUrl: sanitizeChannelMediaUrl(params.bannerUrl),
      bannerGradient: (params.bannerGradient || 'from-blue-600 via-violet-600 to-fuchsia-600').slice(0, 120),
      category: (params.category || 'AI & Creative').trim().slice(0, 48),
      isOfficial,
      followersCount: 0,
    })
    .returning();

  return { ...created, isFollowing: false, creationsCount: 0 };
}

export async function updateCreatorChannel(params: {
  channelId: string;
  actorUid: string;
  actorEmail: string;
  isOwnerAdmin: boolean;
  name?: string;
  handle?: string;
  bio?: string;
  avatarEmoji?: string;
  iconUrl?: string | null;
  avatarUrl?: string | null;
  bannerUrl?: string | null;
  bannerGradient?: string;
  category?: string;
}) {
  await ensureCreatorChannelSchema();
  const [existing] = await db
    .select()
    .from(creatorChannels)
    .where(eq(creatorChannels.id, params.channelId))
    .limit(1);

  if (!existing) {
    return { ok: false as const, status: 404, error: 'Channel not found.' };
  }

  const actorMail = params.actorEmail.trim().toLowerCase();
  const isOwner =
    params.isOwnerAdmin ||
    existing.ownerUid === params.actorUid ||
    (Boolean(existing.ownerEmail) && existing.ownerEmail.toLowerCase() === actorMail);

  if (!isOwner) {
    return { ok: false as const, status: 403, error: 'You can only customize channels you own.' };
  }

  const nextName =
    typeof params.name === 'string' ? params.name.trim().slice(0, 64) : existing.name;
  if (nextName.length < 2) {
    return { ok: false as const, status: 400, error: 'Channel name must be at least 2 characters.' };
  }

  let nextHandle = existing.handle;
  if (typeof params.handle === 'string' && params.handle.trim()) {
    const candidate = sanitizeChannelHandle(params.handle, nextName);
    if (candidate !== existing.handle) {
      const [collision] = await db
        .select({ id: creatorChannels.id })
        .from(creatorChannels)
        .where(and(eq(creatorChannels.handle, candidate), ne(creatorChannels.id, existing.id)))
        .limit(1);
      if (collision) {
        return {
          ok: false as const,
          status: 409,
          error: `Handle @${candidate} is already taken by another channel.`,
        };
      }
      nextHandle = candidate;
    }
  }

  const nextBio =
    typeof params.bio === 'string' ? params.bio.trim().slice(0, 400) : existing.bio;
  const nextEmoji =
    typeof params.avatarEmoji === 'string' && params.avatarEmoji.trim()
      ? params.avatarEmoji.trim().slice(0, 8)
      : existing.avatarEmoji;
  const nextIconUrl =
    params.iconUrl !== undefined ? sanitizeChannelMediaUrl(params.iconUrl) : existing.iconUrl;
  const nextAvatarUrl =
    params.avatarUrl !== undefined ? sanitizeChannelMediaUrl(params.avatarUrl) : existing.avatarUrl;
  const nextBannerUrl =
    params.bannerUrl !== undefined ? sanitizeChannelMediaUrl(params.bannerUrl) : existing.bannerUrl;
  const nextBannerGradient =
    typeof params.bannerGradient === 'string' && params.bannerGradient.trim()
      ? params.bannerGradient.trim().slice(0, 120)
      : existing.bannerGradient;
  const nextCategory =
    typeof params.category === 'string' && params.category.trim()
      ? params.category.trim().slice(0, 48)
      : existing.category;

  const [updated] = await db
    .update(creatorChannels)
    .set({
      name: nextName,
      handle: nextHandle,
      bio: nextBio,
      avatarEmoji: nextEmoji,
      iconUrl: nextIconUrl,
      avatarUrl: nextAvatarUrl,
      bannerUrl: nextBannerUrl,
      bannerGradient: nextBannerGradient,
      category: nextCategory,
      updatedAt: new Date(),
    })
    .where(eq(creatorChannels.id, existing.id))
    .returning();

  return { ok: true as const, channel: updated };
}

export async function toggleFollowCreatorChannel(params: {
  channelId: string;
  followerUid: string;
  followerName: string;
}) {
  const [channel] = await db
    .select()
    .from(creatorChannels)
    .where(eq(creatorChannels.id, params.channelId))
    .limit(1);
  if (!channel) return null;

  const [existing] = await db
    .select()
    .from(channelFollowers)
    .where(
      and(
        eq(channelFollowers.channelId, params.channelId),
        eq(channelFollowers.followerUid, params.followerUid)
      )
    )
    .limit(1);

  let following = false;
  if (existing) {
    await db.delete(channelFollowers).where(eq(channelFollowers.id, existing.id));
    following = false;
  } else {
    await db.insert(channelFollowers).values({
      channelId: params.channelId,
      followerUid: params.followerUid,
      followerName: params.followerName.slice(0, 60),
    });
    following = true;
  }

  const [{ cnt }] = await db
    .select({ cnt: sql<number>`count(*)::int` })
    .from(channelFollowers)
    .where(eq(channelFollowers.channelId, params.channelId));

  const nextCount = Math.max(channel.isOfficial ? 1 : 0, Number(cnt) || 0);
  const [updated] = await db
    .update(creatorChannels)
    .set({ followersCount: nextCount, updatedAt: new Date() })
    .where(eq(creatorChannels.id, params.channelId))
    .returning();

  return { channel: updated, following, followersCount: nextCount };
}

export const VALID_STUDIO_KINDS = [
  'video',
  'game',
  'image',
  'audio',
  'document',
  'code',
  'prompt',
  'other',
] as const;
export type StudioCreationKind = (typeof VALID_STUDIO_KINDS)[number];

export async function listPublishedCreations(params: {
  kind?: string;
  channelId?: string;
  channelHandle?: string;
  category?: string;
  search?: string;
  tag?: string;
  dateRange?: 'all' | 'today' | 'week' | 'month';
  sourceFilter?: 'all' | 'apex' | 'external';
  minLikes?: number;
  minViews?: number;
  sort?: 'popular' | 'newest' | 'views' | 'trending';
  limit?: number;
  viewerUid?: string | null;
  includeDrafts?: boolean;
  mineOnly?: boolean;
}) {
  await ensureOfficialCreatorChannel();

  const statusCond =
    params.includeDrafts && params.viewerUid
      ? or(
          eq(publishedCreations.moderationStatus, 'approved'),
          and(
            eq(publishedCreations.moderationStatus, 'draft'),
            eq(publishedCreations.authorUid, params.viewerUid)
          )
        )!
      : eq(publishedCreations.moderationStatus, 'approved');

  const conditions = [statusCond];
  if (params.mineOnly && params.viewerUid) {
    conditions.push(eq(publishedCreations.authorUid, params.viewerUid));
  }
  if (params.kind && (VALID_STUDIO_KINDS as readonly string[]).includes(params.kind)) {
    conditions.push(eq(publishedCreations.kind, params.kind));
  }
  if (params.channelId) {
    conditions.push(eq(publishedCreations.channelId, params.channelId));
  }
  if (params.channelHandle) {
    conditions.push(eq(creatorChannels.handle, params.channelHandle.toLowerCase().replace(/^@+/, '')));
  }
  if (params.category && params.category !== 'All') {
    conditions.push(eq(publishedCreations.category, params.category));
  }
  if (params.sourceFilter === 'apex') {
    conditions.push(eq(publishedCreations.madeOutsideApex, false));
  } else if (params.sourceFilter === 'external') {
    conditions.push(eq(publishedCreations.madeOutsideApex, true));
  }
  if (typeof params.minLikes === 'number' && params.minLikes > 0) {
    conditions.push(gte(publishedCreations.likesCount, Math.floor(params.minLikes)));
  }
  if (typeof params.minViews === 'number' && params.minViews > 0) {
    conditions.push(gte(publishedCreations.viewsCount, Math.floor(params.minViews)));
  }
  if (params.dateRange && params.dateRange !== 'all') {
    const nowMs = Date.now();
    const offsetMs =
      params.dateRange === 'today'
        ? 24 * 60 * 60 * 1000
        : params.dateRange === 'week'
          ? 7 * 24 * 60 * 60 * 1000
          : 30 * 24 * 60 * 60 * 1000;
    conditions.push(gte(publishedCreations.createdAt, new Date(nowMs - offsetMs)));
  }
  if (params.search && params.search.trim()) {
    const q = `%${params.search.trim()}%`;
    conditions.push(
      or(
        ilike(publishedCreations.title, q),
        ilike(publishedCreations.description, q),
        ilike(publishedCreations.category, q),
        ilike(creatorChannels.name, q),
        ilike(creatorChannels.handle, q),
        sql`${publishedCreations.tagsJson}::text ILIKE ${q}`
      )!
    );
  }
  if (params.tag && params.tag.trim()) {
    const cleanTag = `%${params.tag.trim().replace(/^#+/, '')}%`;
    conditions.push(sql`${publishedCreations.tagsJson}::text ILIKE ${cleanTag}`);
  }

  const orderBy =
    params.sort === 'newest'
      ? [desc(publishedCreations.createdAt)]
      : params.sort === 'views'
        ? [desc(publishedCreations.viewsCount), desc(publishedCreations.likesCount)]
        : params.sort === 'trending'
          ? [
              desc(
                sql`(${publishedCreations.likesCount} * 3 + ${publishedCreations.viewsCount}) / GREATEST(1, EXTRACT(EPOCH FROM (NOW() - ${publishedCreations.createdAt})) / 3600 + 2)`
              ),
              desc(publishedCreations.createdAt),
            ]
          : [desc(publishedCreations.likesCount), desc(publishedCreations.viewsCount), desc(publishedCreations.createdAt)];

  const rows = await db
    .select({
      creation: publishedCreations,
      channel: creatorChannels,
    })
    .from(publishedCreations)
    .innerJoin(creatorChannels, eq(publishedCreations.channelId, creatorChannels.id))
    .where(and(...conditions))
    .orderBy(...orderBy)
    .limit(Math.min(100, Math.max(1, params.limit || 60)));

  return rows.map((r) => ({
    ...r.creation,
    channel: {
      id: r.channel.id,
      name: r.channel.name,
      handle: r.channel.handle,
      avatarEmoji: r.channel.avatarEmoji,
      iconUrl: r.channel.iconUrl,
      avatarUrl: r.channel.avatarUrl,
      bannerUrl: r.channel.bannerUrl,
      bannerGradient: r.channel.bannerGradient,
      isOfficial: r.channel.isOfficial,
      followersCount: r.channel.followersCount,
      ownerUid: r.channel.ownerUid,
      ownerEmail: r.channel.ownerEmail,
    },
  }));
}

export async function getPublishedCreationById(id: string, incrementView = true) {
  const [row] = await db
    .select({
      creation: publishedCreations,
      channel: creatorChannels,
    })
    .from(publishedCreations)
    .innerJoin(creatorChannels, eq(publishedCreations.channelId, creatorChannels.id))
    .where(eq(publishedCreations.id, id))
    .limit(1);

  if (!row) return null;

  let viewsCount = row.creation.viewsCount;
  if (incrementView) {
    const [updated] = await db
      .update(publishedCreations)
      .set({ viewsCount: sql`${publishedCreations.viewsCount} + 1` })
      .where(eq(publishedCreations.id, id))
      .returning({ viewsCount: publishedCreations.viewsCount });
    if (updated) viewsCount = updated.viewsCount;
  }

  return {
    ...row.creation,
    viewsCount,
    channel: {
      id: row.channel.id,
      name: row.channel.name,
      handle: row.channel.handle,
      avatarEmoji: row.channel.avatarEmoji,
      iconUrl: row.channel.iconUrl,
      avatarUrl: row.channel.avatarUrl,
      bannerUrl: row.channel.bannerUrl,
      bannerGradient: row.channel.bannerGradient,
      isOfficial: row.channel.isOfficial,
      followersCount: row.channel.followersCount,
      ownerUid: row.channel.ownerUid,
      ownerEmail: row.channel.ownerEmail,
    },
  };
}

export async function createPublishedCreation(params: {
  channelId: string;
  authorUid: string;
  authorEmail: string;
  kind: StudioCreationKind;
  title: string;
  description?: string;
  category?: string;
  tags?: string[];
  mediaUrl?: string | null;
  thumbnailUrl?: string | null;
  mediaMimeType?: string | null;
  mediaFileName?: string | null;
  mediaSizeBytes?: number | null;
  htmlGameCode?: string | null;
  promptText?: string | null;
  madeOutsideApex?: boolean;
  endScreen?: CreationEndScreenConfig | null;
  isDraft?: boolean;
}) {
  const [channel] = await db
    .select()
    .from(creatorChannels)
    .where(eq(creatorChannels.id, params.channelId))
    .limit(1);

  if (!channel) {
    throw new Error('Selected creator channel not found.');
  }

  const isOwnerOfChannel =
    channel.ownerUid === params.authorUid ||
    (channel.ownerEmail &&
      params.authorEmail &&
      channel.ownerEmail.toLowerCase() === params.authorEmail.trim().toLowerCase());

  if (!isOwnerOfChannel) {
    throw new Error('You can only publish to channels you own.');
  }

  const isDraft = Boolean(params.isDraft);
  const rawTitle = params.title.trim().slice(0, 140);
  const title = rawTitle || (isDraft ? 'Untitled Draft' : '');
  if (!isDraft && title.length < 2) {
    throw new Error('Title must be at least 2 characters.');
  }

  const cleanTags = (params.tags || [])
    .map((t) => String(t).trim().replace(/^#+/, '').slice(0, 32))
    .filter(Boolean)
    .slice(0, 16);

  const safeEndScreen: CreationEndScreenConfig | null =
    params.endScreen && params.endScreen.enabled
      ? {
          enabled: true,
          headline: String(params.endScreen.headline || 'Watch Next & Subscribe').trim().slice(0, 100),
          ctaLabel: String(params.endScreen.ctaLabel || 'Explore Channel').trim().slice(0, 48),
          ctaUrl: params.endScreen.ctaUrl ? String(params.endScreen.ctaUrl).trim().slice(0, 500) : undefined,
          recommendedCreationId: params.endScreen.recommendedCreationId || undefined,
          showSubscribeButton: params.endScreen.showSubscribeButton !== false,
        }
      : null;

  const [created] = await db
    .insert(publishedCreations)
    .values({
      channelId: params.channelId,
      authorUid: params.authorUid,
      kind: params.kind,
      title,
      description: (params.description || '').trim().slice(0, 4000),
      category: (params.category || 'General').trim().slice(0, 48),
      tagsJson: cleanTags,
      mediaUrl: params.mediaUrl ? params.mediaUrl.trim().slice(0, 2000) : null,
      thumbnailUrl: params.thumbnailUrl ? params.thumbnailUrl.trim().slice(0, 2000) : null,
      mediaMimeType: params.mediaMimeType ? params.mediaMimeType.trim().slice(0, 120) : null,
      mediaFileName: params.mediaFileName ? params.mediaFileName.trim().slice(0, 200) : null,
      mediaSizeBytes:
        typeof params.mediaSizeBytes === 'number' && Number.isFinite(params.mediaSizeBytes)
          ? Math.max(0, Math.round(params.mediaSizeBytes))
          : null,
      htmlGameCode: params.htmlGameCode ? params.htmlGameCode.slice(0, 300_000) : null,
      promptText: params.promptText ? params.promptText.trim().slice(0, 8000) : null,
      madeOutsideApex: Boolean(params.madeOutsideApex),
      endScreenJson: safeEndScreen,
      moderationStatus: isDraft ? 'draft' : 'approved',
    })
    .returning();

  return {
    ...created,
    channel: {
      id: channel.id,
      name: channel.name,
      handle: channel.handle,
      avatarEmoji: channel.avatarEmoji,
      iconUrl: channel.iconUrl,
      avatarUrl: channel.avatarUrl,
      bannerUrl: channel.bannerUrl,
      bannerGradient: channel.bannerGradient,
      isOfficial: channel.isOfficial,
      followersCount: channel.followersCount,
      ownerUid: channel.ownerUid,
      ownerEmail: channel.ownerEmail,
    },
  };
}

export async function toggleLikePublishedCreation(id: string, userUid: string) {
  const [existing] = await db
    .select()
    .from(publishedCreations)
    .where(eq(publishedCreations.id, id))
    .limit(1);
  if (!existing) return null;

  const likedBy = Array.isArray(existing.likedByUids) ? [...existing.likedByUids] : [];
  const idx = likedBy.indexOf(userUid);
  let liked = false;
  if (idx >= 0) {
    likedBy.splice(idx, 1);
    liked = false;
  } else {
    likedBy.push(userUid);
    liked = true;
  }

  const [updated] = await db
    .update(publishedCreations)
    .set({
      likedByUids: likedBy,
      likesCount: likedBy.length,
      updatedAt: new Date(),
    })
    .where(eq(publishedCreations.id, id))
    .returning();

  return { item: updated, liked };
}

export async function addCommentToPublishedCreation(params: {
  creationId: string;
  authorUid: string;
  authorName: string;
  text: string;
}) {
  const cleanText = params.text.trim().slice(0, 1000);
  if (cleanText.length < 1) {
    throw new Error('Comment cannot be empty.');
  }
  const [existing] = await db
    .select()
    .from(publishedCreations)
    .where(eq(publishedCreations.id, params.creationId))
    .limit(1);
  if (!existing) return null;

  const comments: CreationComment[] = Array.isArray(existing.commentsJson)
    ? [...existing.commentsJson]
    : [];
  const newComment: CreationComment = {
    id: crypto.randomUUID(),
    authorUid: params.authorUid,
    authorName: params.authorName.slice(0, 60),
    text: cleanText,
    createdAt: new Date().toISOString(),
  };
  comments.unshift(newComment);
  const trimmed = comments.slice(0, 200);

  const [updated] = await db
    .update(publishedCreations)
    .set({ commentsJson: trimmed, updatedAt: new Date() })
    .where(eq(publishedCreations.id, params.creationId))
    .returning();

  return { comment: newComment, comments: updated.commentsJson };
}

export async function updatePublishedCreation(params: {
  id: string;
  actorUid: string;
  isOwnerAdmin: boolean;
  title?: string;
  description?: string;
  category?: string;
  tags?: string[];
  thumbnailUrl?: string | null;
  mediaUrl?: string | null;
  mediaMimeType?: string | null;
  mediaFileName?: string | null;
  mediaSizeBytes?: number | null;
  kind?: StudioCreationKind;
  endScreen?: CreationEndScreenConfig | null;
  isDraft?: boolean;
}) {
  const [existing] = await db
    .select()
    .from(publishedCreations)
    .where(eq(publishedCreations.id, params.id))
    .limit(1);
  if (!existing) return { ok: false as const, status: 404, error: 'Creation not found.' };
  if (existing.authorUid !== params.actorUid && !params.isOwnerAdmin) {
    return { ok: false as const, status: 403, error: 'You can only edit your own published creations.' };
  }

  const nextModerationStatus =
    typeof params.isDraft === 'boolean'
      ? params.isDraft
        ? 'draft'
        : 'approved'
      : existing.moderationStatus;

  const nextTitle =
    typeof params.title === 'string' ? params.title.trim().slice(0, 140) : existing.title;
  if (nextModerationStatus !== 'draft' && nextTitle.length < 2) {
    return { ok: false as const, status: 400, error: 'Title must be at least 2 characters.' };
  }

  const nextDescription =
    typeof params.description === 'string'
      ? params.description.trim().slice(0, 4000)
      : existing.description;

  const nextCategory =
    typeof params.category === 'string' && params.category.trim()
      ? params.category.trim().slice(0, 48)
      : existing.category;

  const nextTags = Array.isArray(params.tags)
    ? params.tags
        .map((t) => String(t).trim().replace(/^#+/, '').slice(0, 32))
        .filter(Boolean)
        .slice(0, 16)
    : existing.tagsJson;

  const nextThumbnailUrl =
    params.thumbnailUrl !== undefined
      ? params.thumbnailUrl
        ? params.thumbnailUrl.trim().slice(0, 2000)
        : null
      : existing.thumbnailUrl;

  const nextMediaUrl =
    params.mediaUrl !== undefined
      ? params.mediaUrl
        ? params.mediaUrl.trim().slice(0, 2000)
        : null
      : existing.mediaUrl;

  const nextMediaMimeType =
    params.mediaMimeType !== undefined
      ? params.mediaMimeType
        ? params.mediaMimeType.trim().slice(0, 120)
        : null
      : existing.mediaMimeType;

  const nextMediaFileName =
    params.mediaFileName !== undefined
      ? params.mediaFileName
        ? params.mediaFileName.trim().slice(0, 200)
        : null
      : existing.mediaFileName;

  const nextMediaSizeBytes =
    params.mediaSizeBytes !== undefined
      ? typeof params.mediaSizeBytes === 'number' && Number.isFinite(params.mediaSizeBytes)
        ? Math.max(0, Math.round(params.mediaSizeBytes))
        : null
      : existing.mediaSizeBytes;

  const nextKind: StudioCreationKind =
    params.kind && (VALID_STUDIO_KINDS as readonly string[]).includes(params.kind)
      ? params.kind
      : (existing.kind as StudioCreationKind);

  let nextEndScreen = existing.endScreenJson;
  if (params.endScreen !== undefined) {
    nextEndScreen =
      params.endScreen && params.endScreen.enabled
        ? {
            enabled: true,
            headline: String(params.endScreen.headline || 'Watch Next & Subscribe').trim().slice(0, 100),
            ctaLabel: String(params.endScreen.ctaLabel || 'Explore Channel').trim().slice(0, 48),
            ctaUrl: params.endScreen.ctaUrl
              ? String(params.endScreen.ctaUrl).trim().slice(0, 500)
              : undefined,
            recommendedCreationId: params.endScreen.recommendedCreationId || undefined,
            showSubscribeButton: params.endScreen.showSubscribeButton !== false,
          }
        : null;
  }

  const [updated] = await db
    .update(publishedCreations)
    .set({
      title: nextTitle || 'Untitled Draft',
      description: nextDescription,
      category: nextCategory,
      tagsJson: nextTags,
      thumbnailUrl: nextThumbnailUrl,
      mediaUrl: nextMediaUrl,
      mediaMimeType: nextMediaMimeType,
      mediaFileName: nextMediaFileName,
      mediaSizeBytes: nextMediaSizeBytes,
      kind: nextKind,
      endScreenJson: nextEndScreen,
      moderationStatus: nextModerationStatus,
      updatedAt: new Date(),
    })
    .where(eq(publishedCreations.id, params.id))
    .returning();

  const [channel] = await db
    .select()
    .from(creatorChannels)
    .where(eq(creatorChannels.id, updated.channelId))
    .limit(1);

  return {
    ok: true as const,
    creation: {
      ...updated,
      channel: channel
        ? {
            id: channel.id,
            name: channel.name,
            handle: channel.handle,
            avatarEmoji: channel.avatarEmoji,
            iconUrl: channel.iconUrl,
            avatarUrl: channel.avatarUrl,
            bannerUrl: channel.bannerUrl,
            bannerGradient: channel.bannerGradient,
            isOfficial: channel.isOfficial,
            followersCount: channel.followersCount,
            ownerUid: channel.ownerUid,
            ownerEmail: channel.ownerEmail,
          }
        : undefined,
    },
  };
}

export async function deletePublishedCreation(
  id: string,
  actorUid: string,
  isOwnerAdmin: boolean
) {
  const [existing] = await db
    .select()
    .from(publishedCreations)
    .where(eq(publishedCreations.id, id))
    .limit(1);
  if (!existing) return { ok: false as const, status: 404, error: 'Creation not found.' };
  if (existing.authorUid !== actorUid && !isOwnerAdmin) {
    return { ok: false as const, status: 403, error: 'You can only delete your own published creations.' };
  }
  await db.delete(publishedCreations).where(eq(publishedCreations.id, id));
  return { ok: true as const };
}

// ============================================================================
// 7. Unique Usernames, People Search, Friends & Trusted Friends, 1-on-1 DMs,
//    Emoji Reactions & 24-Hour Social Stories
// ============================================================================
const RESERVED_USERNAMES = new Set([
  'apex',
  'apexnova',
  'admin',
  'system',
  'support',
  'official',
  'founder',
  'everyone',
  'here',
]);

export function sanitizeUsernameInput(raw: string): string {
  return String(raw || '')
    .trim()
    .toLowerCase()
    .replace(/^@+/, '')
    .replace(/[^a-z0-9_]/g, '')
    .slice(0, 24);
}

export function validateUsernameFormat(raw: string, userEmail?: string): { valid: boolean; normalized: string; error?: string } {
  const normalized = sanitizeUsernameInput(raw);
  if (normalized.length < 3) {
    return { valid: false, normalized, error: 'Username must be at least 3 characters (letters, numbers, or underscores).' };
  }
  if (normalized.length > 24) {
    return { valid: false, normalized, error: 'Username must be 24 characters or fewer.' };
  }
  if (!/^[a-z][a-z0-9_]{2,23}$/.test(normalized)) {
    return { valid: false, normalized, error: 'Username must start with a letter and use only letters, numbers, or underscores.' };
  }
  const isFounder = (userEmail || '').trim().toLowerCase() === OFFICIAL_FOUNDER_EMAIL;
  if (normalized === OFFICIAL_CHANNEL_HANDLE && !isFounder) {
    return { valid: false, normalized, error: '@apexnovacreator is reserved for the official APEXNOVA Founder.' };
  }
  if (RESERVED_USERNAMES.has(normalized) && !isFounder) {
    return { valid: false, normalized, error: `@${normalized} is a reserved system handle.` };
  }
  return { valid: true, normalized };
}

export async function getOrSyncSocialProfile(params: {
  uid: string;
  email: string;
  displayName?: string;
  photoUrl?: string | null;
}) {
  const user = await upsertUserRecord(params);
  let resolvedUsername = user.username;

  // Automatically reserve & bind @apexnovacreator for the Founder account if not yet set
  if (!resolvedUsername && params.email.trim().toLowerCase() === OFFICIAL_FOUNDER_EMAIL) {
    const [existingOwnerHandle] = await db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.username, OFFICIAL_CHANNEL_HANDLE))
      .limit(1);
    if (!existingOwnerHandle) {
      const [updated] = await db
        .update(users)
        .set({ username: OFFICIAL_CHANNEL_HANDLE, updatedAt: new Date() })
        .where(eq(users.id, params.uid))
        .returning();
      if (updated) resolvedUsername = updated.username;
    }
  }

  return {
    id: user.id,
    username: resolvedUsername,
    displayName: user.displayName,
    bio: user.bio || '',
    statusNote: user.statusNote || '',
    photoUrl: user.photoUrl,
    needsUsernameSetup: !resolvedUsername,
    isOfficialFounder: params.email.trim().toLowerCase() === OFFICIAL_FOUNDER_EMAIL,
  };
}

export async function checkUsernameAvailability(rawUsername: string, excludeUid?: string, userEmail?: string) {
  const check = validateUsernameFormat(rawUsername, userEmail);
  if (!check.valid) {
    return { available: false, normalized: check.normalized, reason: check.error || 'Invalid username.' };
  }
  const conditions = [eq(users.username, check.normalized)];
  if (excludeUid) {
    conditions.push(ne(users.id, excludeUid));
  }
  const [taken] = await db
    .select({ id: users.id })
    .from(users)
    .where(and(...conditions))
    .limit(1);

  if (taken) {
    return { available: false, normalized: check.normalized, reason: `@${check.normalized} is already taken. Try adding numbers or an underscore.` };
  }
  return { available: true, normalized: check.normalized };
}

export async function updateSocialProfile(params: {
  uid: string;
  email: string;
  username?: string;
  displayName?: string;
  bio?: string;
  statusNote?: string;
}) {
  await upsertUserRecord({ uid: params.uid, email: params.email, displayName: params.displayName });

  const patch: Partial<typeof users.$inferInsert> = {
    updatedAt: new Date(),
  };

  if (typeof params.username === 'string' && params.username.trim().length > 0) {
    const avail = await checkUsernameAvailability(params.username, params.uid, params.email);
    if (!avail.available) {
      const err = new Error(avail.reason || 'Username is unavailable.') as Error & { statusCode?: number };
      err.statusCode = 409;
      throw err;
    }
    patch.username = avail.normalized;
  }

  if (typeof params.displayName === 'string' && params.displayName.trim().length >= 2) {
    patch.displayName = params.displayName.trim().slice(0, 60);
  }
  if (typeof params.bio === 'string') {
    patch.bio = params.bio.trim().slice(0, 220);
  }
  if (typeof params.statusNote === 'string') {
    patch.statusNote = params.statusNote.trim().slice(0, 90);
  }

  const [updated] = await db
    .update(users)
    .set(patch)
    .where(eq(users.id, params.uid))
    .returning();

  return {
    id: updated.id,
    username: updated.username,
    displayName: updated.displayName,
    bio: updated.bio || '',
    statusNote: updated.statusNote || '',
    photoUrl: updated.photoUrl,
    needsUsernameSetup: !updated.username,
    isOfficialFounder: updated.email.trim().toLowerCase() === OFFICIAL_FOUNDER_EMAIL,
  };
}

export async function searchPeopleByUsernameOrName(params: {
  query: string;
  viewerUid: string;
  liveOnlineUids: Set<string>;
  limit?: number;
}) {
  const raw = params.query.trim().replace(/^@+/, '');
  const limit = Math.min(30, Math.max(1, params.limit || 20));

  const rows = raw.length > 0
    ? await db
        .select({
          id: users.id,
          username: users.username,
          displayName: users.displayName,
          bio: users.bio,
          statusNote: users.statusNote,
          photoUrl: users.photoUrl,
          email: users.email,
          lastSeenAt: users.lastSeenAt,
        })
        .from(users)
        .where(
          and(
            ne(users.id, params.viewerUid),
            or(
              ilike(users.username, `%${raw}%`),
              ilike(users.displayName, `%${raw}%`)
            )
          )
        )
        .orderBy(desc(users.lastSeenAt))
        .limit(limit)
    : await db
        .select({
          id: users.id,
          username: users.username,
          displayName: users.displayName,
          bio: users.bio,
          statusNote: users.statusNote,
          photoUrl: users.photoUrl,
          email: users.email,
          lastSeenAt: users.lastSeenAt,
        })
        .from(users)
        .where(ne(users.id, params.viewerUid))
        .orderBy(desc(users.lastSeenAt))
        .limit(limit);

  const relRows = await db
    .select()
    .from(friendships)
    .where(or(eq(friendships.requesterUid, params.viewerUid), eq(friendships.addresseeUid, params.viewerUid)));

  const relMap = new Map<
    string,
    { status: 'pending_outgoing' | 'pending_incoming' | 'accepted'; isTrusted: boolean }
  >();
  for (const r of relRows) {
    const otherUid = r.requesterUid === params.viewerUid ? r.addresseeUid : r.requesterUid;
    if (r.status === 'accepted') {
      const isTrusted =
        r.requesterUid === params.viewerUid ? r.isTrustedByRequester : r.isTrustedByAddressee;
      relMap.set(otherUid, { status: 'accepted', isTrusted });
    } else if (r.requesterUid === params.viewerUid) {
      relMap.set(otherUid, { status: 'pending_outgoing', isTrusted: false });
    } else {
      relMap.set(otherUid, { status: 'pending_incoming', isTrusted: false });
    }
  }

  return rows.map((u) => {
    const rel = relMap.get(u.id);
    const isOnline =
      params.liveOnlineUids.has(u.id) ||
      Boolean(u.lastSeenAt && Date.now() - new Date(u.lastSeenAt).getTime() < 90_000);
    return {
      uid: u.id,
      username: u.username,
      displayName: u.displayName,
      bio: u.bio || '',
      statusNote: u.statusNote || '',
      photoUrl: u.photoUrl,
      isOfficial: u.email.trim().toLowerCase() === OFFICIAL_FOUNDER_EMAIL || u.username === OFFICIAL_CHANNEL_HANDLE,
      isOnline,
      lastSeenAt: u.lastSeenAt ? new Date(u.lastSeenAt).toISOString() : null,
      friendshipStatus: rel?.status || ('none' as const),
      isTrustedFriend: Boolean(rel?.isTrusted),
    };
  });
}

export async function listFriendsAndRequests(params: {
  uid: string;
  liveOnlineUids: Set<string>;
}) {
  const rels = await db
    .select()
    .from(friendships)
    .where(or(eq(friendships.requesterUid, params.uid), eq(friendships.addresseeUid, params.uid)))
    .orderBy(desc(friendships.updatedAt));

  if (rels.length === 0) {
    return { friends: [], trustedFriends: [], incomingRequests: [], outgoingRequests: [] };
  }

  const otherUids = Array.from(
    new Set(rels.map((r) => (r.requesterUid === params.uid ? r.addresseeUid : r.requesterUid)))
  );
  const people = await db
    .select({
      id: users.id,
      username: users.username,
      displayName: users.displayName,
      bio: users.bio,
      statusNote: users.statusNote,
      photoUrl: users.photoUrl,
      email: users.email,
      lastSeenAt: users.lastSeenAt,
    })
    .from(users)
    .where(inArray(users.id, otherUids));

  const userMap = new Map(people.map((p) => [p.id, p]));

  const friends: Array<Record<string, unknown>> = [];
  const trustedFriends: Array<Record<string, unknown>> = [];
  const incomingRequests: Array<Record<string, unknown>> = [];
  const outgoingRequests: Array<Record<string, unknown>> = [];

  for (const r of rels) {
    const isReq = r.requesterUid === params.uid;
    const otherUid = isReq ? r.addresseeUid : r.requesterUid;
    const p = userMap.get(otherUid);
    if (!p) continue;
    const isOnline =
      params.liveOnlineUids.has(p.id) ||
      Boolean(p.lastSeenAt && Date.now() - new Date(p.lastSeenAt).getTime() < 90_000);
    const isTrusted = isReq ? r.isTrustedByRequester : r.isTrustedByAddressee;
    const theyTrustMe = isReq ? r.isTrustedByAddressee : r.isTrustedByRequester;

    const entry = {
      uid: p.id,
      username: p.username,
      displayName: p.displayName,
      bio: p.bio || '',
      statusNote: p.statusNote || '',
      photoUrl: p.photoUrl,
      isOfficial: p.email.trim().toLowerCase() === OFFICIAL_FOUNDER_EMAIL || p.username === OFFICIAL_CHANNEL_HANDLE,
      isOnline,
      lastSeenAt: p.lastSeenAt ? new Date(p.lastSeenAt).toISOString() : null,
      isTrustedFriend: isTrusted,
      theyTrustMe,
      friendshipId: r.id,
      since: r.updatedAt,
    };

    if (r.status === 'accepted') {
      friends.push(entry);
      if (isTrusted) trustedFriends.push(entry);
    } else if (isReq) {
      outgoingRequests.push(entry);
    } else {
      incomingRequests.push(entry);
    }
  }

  return { friends, trustedFriends, incomingRequests, outgoingRequests };
}

export async function sendFriendRequest(params: { requesterUid: string; targetUid: string }) {
  if (params.requesterUid === params.targetUid) {
    throw new Error('You cannot send a friend request to yourself.');
  }
  const [targetUser] = await db
    .select({ id: users.id, displayName: users.displayName, username: users.username })
    .from(users)
    .where(eq(users.id, params.targetUid))
    .limit(1);
  if (!targetUser) {
    throw new Error('User not found.');
  }

  const [existing] = await db
    .select()
    .from(friendships)
    .where(
      or(
        and(eq(friendships.requesterUid, params.requesterUid), eq(friendships.addresseeUid, params.targetUid)),
        and(eq(friendships.requesterUid, params.targetUid), eq(friendships.addresseeUid, params.requesterUid))
      )
    )
    .limit(1);

  if (existing) {
    if (existing.status === 'accepted') {
      return { status: 'accepted', alreadyFriends: true, targetUser };
    }
    // If the other person already requested us, auto-accept!
    if (existing.addresseeUid === params.requesterUid) {
      await db
        .update(friendships)
        .set({ status: 'accepted', updatedAt: new Date() })
        .where(eq(friendships.id, existing.id));
      return { status: 'accepted', autoAccepted: true, targetUser };
    }
    return { status: 'pending_outgoing', targetUser };
  }

  await db.insert(friendships).values({
    requesterUid: params.requesterUid,
    addresseeUid: params.targetUid,
    status: 'pending',
  });

  return { status: 'pending_outgoing', targetUser };
}

export async function respondToFriendRequest(params: {
  actorUid: string;
  requesterUid: string;
  action: 'accept' | 'decline';
}) {
  const [existing] = await db
    .select()
    .from(friendships)
    .where(
      and(
        eq(friendships.requesterUid, params.requesterUid),
        eq(friendships.addresseeUid, params.actorUid),
        eq(friendships.status, 'pending')
      )
    )
    .limit(1);
  if (!existing) {
    throw new Error('Friend request not found.');
  }
  if (params.action === 'decline') {
    await db.delete(friendships).where(eq(friendships.id, existing.id));
    return { status: 'declined' };
  }
  await db
    .update(friendships)
    .set({ status: 'accepted', updatedAt: new Date() })
    .where(eq(friendships.id, existing.id));
  return { status: 'accepted' };
}

export async function toggleTrustedFriend(params: { actorUid: string; targetUid: string }) {
  const [existing] = await db
    .select()
    .from(friendships)
    .where(
      and(
        eq(friendships.status, 'accepted'),
        or(
          and(eq(friendships.requesterUid, params.actorUid), eq(friendships.addresseeUid, params.targetUid)),
          and(eq(friendships.requesterUid, params.targetUid), eq(friendships.addresseeUid, params.actorUid))
        )
      )
    )
    .limit(1);

  if (!existing) {
    throw new Error('Add this person as a Friend first before marking them as a Trusted Friend.');
  }

  const isReq = existing.requesterUid === params.actorUid;
  const nextTrusted = isReq ? !existing.isTrustedByRequester : !existing.isTrustedByAddressee;

  await db
    .update(friendships)
    .set(
      isReq
        ? { isTrustedByRequester: nextTrusted, updatedAt: new Date() }
        : { isTrustedByAddressee: nextTrusted, updatedAt: new Date() }
    )
    .where(eq(friendships.id, existing.id));

  return { isTrustedFriend: nextTrusted };
}

export async function removeFriendship(params: { actorUid: string; targetUid: string }) {
  await db
    .delete(friendships)
    .where(
      or(
        and(eq(friendships.requesterUid, params.actorUid), eq(friendships.addresseeUid, params.targetUid)),
        and(eq(friendships.requesterUid, params.targetUid), eq(friendships.addresseeUid, params.actorUid))
      )
    );
  return { ok: true };
}

export async function openOrCreateDirectMessageRoom(params: {
  actorUid: string;
  actorName: string;
  targetUid: string;
}) {
  if (params.actorUid === params.targetUid) {
    throw new Error('Cannot open a direct chat with yourself.');
  }
  const [targetUser] = await db
    .select()
    .from(users)
    .where(eq(users.id, params.targetUid))
    .limit(1);
  if (!targetUser) {
    throw new Error('Recipient user not found.');
  }

  const pairKey = [params.actorUid, params.targetUid].sort().join(':');
  const [existing] = await db
    .select()
    .from(chatServers)
    .where(eq(chatServers.dmPairKey, pairKey))
    .limit(1);

  if (existing) {
    return { server: existing, targetUser };
  }

  const label = targetUser.username ? `@${targetUser.username}` : targetUser.displayName;
  const inviteCode = generateShortCode('DM-', 4);
  const [created] = await db
    .insert(chatServers)
    .values({
      name: `${params.actorName.slice(0, 24)} & ${targetUser.displayName.slice(0, 24)}`,
      description: `Private 1-on-1 Direct Chat & Calls (${label})`,
      iconEmoji: '💬',
      inviteCode,
      ownerUid: params.actorUid,
      ownerName: params.actorName.slice(0, 60),
      aiCoHostEnabled: true,
      isDirectMessage: true,
      dmPairKey: pairKey,
    })
    .returning();

  await db.insert(chatServerMembers).values([
    {
      serverId: created.id,
      userUid: params.actorUid,
      displayName: params.actorName.slice(0, 60),
      role: 'owner',
    },
    {
      serverId: created.id,
      userUid: targetUser.id,
      displayName: targetUser.displayName.slice(0, 60),
      role: 'member',
    },
  ]);

  await db.insert(chatServerMessages).values({
    serverId: created.id,
    senderUid: 'system',
    senderName: 'APEXNOVA Direct',
    senderKind: 'system',
    content: `Direct chat started! Snap photos, send stickers/GIFs, react with emojis, start a Voice or Video call, or tag @apex whenever you want AI help.`,
  });

  return { server: created, targetUser };
}

export async function toggleServerMessageReaction(params: {
  serverId: string;
  messageId: string;
  userUid: string;
  emoji: string;
}) {
  const cleanEmoji = params.emoji.trim().slice(0, 12);
  if (!cleanEmoji) {
    throw new Error('Emoji is required.');
  }
  const [msg] = await db
    .select()
    .from(chatServerMessages)
    .where(
      and(eq(chatServerMessages.id, params.messageId), eq(chatServerMessages.serverId, params.serverId))
    )
    .limit(1);

  if (!msg) return null;

  const current: Record<string, string[]> =
    msg.reactionsJson && typeof msg.reactionsJson === 'object' ? { ...msg.reactionsJson } : {};
  const list = Array.isArray(current[cleanEmoji]) ? [...current[cleanEmoji]] : [];
  const idx = list.indexOf(params.userUid);
  if (idx >= 0) {
    list.splice(idx, 1);
    if (list.length === 0) delete current[cleanEmoji];
    else current[cleanEmoji] = list;
  } else {
    list.push(params.userUid);
    current[cleanEmoji] = list;
  }

  const [updated] = await db
    .update(chatServerMessages)
    .set({ reactionsJson: current })
    .where(eq(chatServerMessages.id, msg.id))
    .returning();

  return updated;
}

export async function listVisibleSocialStories(viewerUid: string) {
  const now = new Date();
  const active = await db
    .select()
    .from(socialStories)
    .where(gt(socialStories.expiresAt, now))
    .orderBy(desc(socialStories.createdAt))
    .limit(50);

  if (active.length === 0) return [];

  // Determine which authors have marked viewerUid as a Trusted Friend
  const rels = await db
    .select()
    .from(friendships)
    .where(
      and(
        eq(friendships.status, 'accepted'),
        or(eq(friendships.requesterUid, viewerUid), eq(friendships.addresseeUid, viewerUid))
      )
    );

  const trustedAuthorsSet = new Set<string>([viewerUid]);
  for (const r of rels) {
    if (r.requesterUid === viewerUid && r.isTrustedByAddressee) {
      trustedAuthorsSet.add(r.addresseeUid);
    } else if (r.addresseeUid === viewerUid && r.isTrustedByRequester) {
      trustedAuthorsSet.add(r.requesterUid);
    }
  }

  return active.filter((s) => !s.trustedOnly || trustedAuthorsSet.has(s.authorUid));
}

export async function createSocialStory(params: {
  authorUid: string;
  authorName: string;
  authorUsername?: string;
  caption?: string;
  mediaUrl?: string | null;
  bgGradient?: string;
  trustedOnly?: boolean;
}) {
  const caption = (params.caption || '').trim().slice(0, 280);
  const mediaUrl = params.mediaUrl ? params.mediaUrl.trim().slice(0, 2000) : null;
  if (!caption && !mediaUrl) {
    throw new Error('Add a photo or caption to post a story.');
  }
  const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);
  const [created] = await db
    .insert(socialStories)
    .values({
      authorUid: params.authorUid,
      authorName: params.authorName.slice(0, 60),
      authorUsername: (params.authorUsername || '').trim().toLowerCase().replace(/^@+/, '').slice(0, 24),
      caption,
      mediaUrl,
      bgGradient: (params.bgGradient || 'from-blue-600 via-indigo-600 to-purple-600').slice(0, 120),
      trustedOnly: Boolean(params.trustedOnly),
      expiresAt,
    })
    .returning();
  return created;
}

// ============================================================================
// 8. ApexNova Studio Safety Moderation & 8-Strike Permanent Studio Ban
// ============================================================================
export const STUDIO_MAX_STRIKES = 8;

export async function getUserStudioModerationStatus(userUid: string) {
  const [userRow] = await db
    .select({
      studioStrikesCount: users.studioStrikesCount,
      studioBanned: users.studioBanned,
      studioBannedAt: users.studioBannedAt,
      studioBanReason: users.studioBanReason,
    })
    .from(users)
    .where(eq(users.id, userUid))
    .limit(1);

  const recentStrikes = await db
    .select()
    .from(studioModerationStrikes)
    .where(eq(studioModerationStrikes.userUid, userUid))
    .orderBy(desc(studioModerationStrikes.createdAt))
    .limit(12);

  const strikesCount = userRow?.studioStrikesCount ?? 0;
  const isBanned = Boolean(userRow?.studioBanned) || strikesCount >= STUDIO_MAX_STRIKES;

  return {
    strikesCount,
    maxStrikes: STUDIO_MAX_STRIKES,
    remainingBeforeBan: Math.max(0, STUDIO_MAX_STRIKES - strikesCount),
    isBanned,
    bannedAt: userRow?.studioBannedAt ?? null,
    banReason:
      userRow?.studioBanReason ||
      (isBanned ? 'Permanently banned after reaching 8 ApexNova Studio safety flags.' : ''),
    recentStrikes,
  };
}

export async function recordStudioModerationStrike(params: {
  targetUid: string;
  targetEmail?: string;
  creationId?: string | null;
  category: string;
  reason: string;
  source: 'auto_safety' | 'community_flag' | 'admin';
  reporterUid?: string | null;
}) {
  // Ensure user row exists before incrementing strikes
  const [existingUser] = await db
    .select()
    .from(users)
    .where(eq(users.id, params.targetUid))
    .limit(1);

  if (!existingUser) {
    await upsertUserRecord({
      uid: params.targetUid,
      email: params.targetEmail || `${params.targetUid}@apexnova.local`,
      displayName: 'Studio Creator',
    });
  }

  await db.insert(studioModerationStrikes).values({
    userUid: params.targetUid,
    creationId: params.creationId ?? null,
    category: params.category.slice(0, 48),
    reason: params.reason.slice(0, 400),
    source: params.source,
    reporterUid: params.reporterUid ?? null,
  });

  const [freshUser] = await db
    .select({ studioStrikesCount: users.studioStrikesCount })
    .from(users)
    .where(eq(users.id, params.targetUid))
    .limit(1);

  const nextCount = (freshUser?.studioStrikesCount ?? 0) + 1;
  const shouldBan = nextCount >= STUDIO_MAX_STRIKES;

  await db
    .update(users)
    .set({
      studioStrikesCount: nextCount,
      studioBanned: shouldBan,
      studioBannedAt: shouldBan ? new Date() : undefined,
      studioBanReason: shouldBan
        ? `Permanently banned from ApexNova Studio after ${nextCount}/${STUDIO_MAX_STRIKES} safety flags (${params.category}).`
        : undefined,
      updatedAt: new Date(),
    })
    .where(eq(users.id, params.targetUid));

  return {
    strikesCount: nextCount,
    maxStrikes: STUDIO_MAX_STRIKES,
    isBanned: shouldBan,
    remainingBeforeBan: Math.max(0, STUDIO_MAX_STRIKES - nextCount),
  };
}

export async function flagPublishedCreation(params: {
  creationId: string;
  reporterUid: string;
  category: string;
  reason: string;
  isAdmin: boolean;
}) {
  const [creation] = await db
    .select()
    .from(publishedCreations)
    .where(eq(publishedCreations.id, params.creationId))
    .limit(1);

  if (!creation) return null;

  const flaggedBy = Array.isArray(creation.flaggedByUids) ? [...creation.flaggedByUids] : [];
  if (!params.isAdmin && flaggedBy.includes(params.reporterUid)) {
    throw new Error('You have already flagged this upload.');
  }
  if (!flaggedBy.includes(params.reporterUid)) {
    flaggedBy.push(params.reporterUid);
  }

  const nextFlagsCount = flaggedBy.length;
  const severeCategory = ['nudity', 'explicit', 'violence', 'illegal', 'hate'].includes(params.category);
  // Hide violating content immediately on admin action, severe flag, or >= 2 unique flags
  const shouldRemove = params.isAdmin || severeCategory || nextFlagsCount >= 2;

  await db
    .update(publishedCreations)
    .set({
      flaggedByUids: flaggedBy,
      flagsCount: nextFlagsCount,
      moderationStatus: shouldRemove ? 'removed' : creation.moderationStatus,
      updatedAt: new Date(),
    })
    .where(eq(publishedCreations.id, params.creationId));

  // Record a strike against the uploader (1 strike per valid flag; 8 strikes = permanent Studio ban!)
  const strikeResult = await recordStudioModerationStrike({
    targetUid: creation.authorUid,
    creationId: creation.id,
    category: params.category,
    reason: params.reason || `Flagged for ${params.category}`,
    source: params.isAdmin ? 'admin' : 'community_flag',
    reporterUid: params.reporterUid,
  });

  return {
    creationId: creation.id,
    flagsCount: nextFlagsCount,
    removed: shouldRemove,
    authorStrikesCount: strikeResult.strikesCount,
    authorBanned: strikeResult.isBanned,
    maxStrikes: STUDIO_MAX_STRIKES,
  };
}

// ============================================================================
// 9. Web Push Subscriptions (Real Phone & Multi-Device Notifications)
// ============================================================================
export async function upsertPushSubscription(params: {
  userUid: string;
  endpoint: string;
  p256dh: string;
  auth: string;
  deviceLabel?: string;
}) {
  const endpoint = params.endpoint.trim().slice(0, 2000);
  const p256dh = params.p256dh.trim().slice(0, 512);
  const auth = params.auth.trim().slice(0, 512);
  if (!endpoint.startsWith('https://') || !p256dh || !auth) {
    throw new Error('Invalid push subscription payload.');
  }
  const deviceLabel = (params.deviceLabel || 'Phone / Browser').trim().slice(0, 80);

  const [existing] = await db
    .select()
    .from(pushSubscriptions)
    .where(eq(pushSubscriptions.endpoint, endpoint))
    .limit(1);

  if (existing) {
    const [updated] = await db
      .update(pushSubscriptions)
      .set({
        userUid: params.userUid,
        p256dh,
        auth,
        deviceLabel,
        updatedAt: new Date(),
      })
      .where(eq(pushSubscriptions.id, existing.id))
      .returning();
    return updated;
  }

  const [created] = await db
    .insert(pushSubscriptions)
    .values({
      userUid: params.userUid,
      endpoint,
      p256dh,
      auth,
      deviceLabel,
    })
    .returning();
  return created;
}

export async function deletePushSubscription(endpoint: string, userUid?: string) {
  const clean = endpoint.trim();
  if (!clean) return;
  if (userUid) {
    await db
      .delete(pushSubscriptions)
      .where(and(eq(pushSubscriptions.endpoint, clean), eq(pushSubscriptions.userUid, userUid)));
  } else {
    await db.delete(pushSubscriptions).where(eq(pushSubscriptions.endpoint, clean));
  }
}

export async function listPushSubscriptionsForUsers(userUids: string[]) {
  const clean = Array.from(new Set(userUids.filter(Boolean)));
  if (!clean.length) return [];
  return db
    .select()
    .from(pushSubscriptions)
    .where(inArray(pushSubscriptions.userUid, clean));
}

export async function listAllPushSubscriptions() {
  return db.select().from(pushSubscriptions).limit(2000);
}

// ============================================================================
// Owner-Only Backend User Directory & Subscription Ledger Queries
// ============================================================================
export async function listAllUsersForOwnerDirectory(limit = 500) {
  const safeLimit = Math.max(1, Math.min(1000, Math.round(limit)));
  return db
    .select({
      id: users.id,
      email: users.email,
      displayName: users.displayName,
      username: users.username,
      photoUrl: users.photoUrl,
      totalOnlineSeconds: users.totalOnlineSeconds,
      lastSeenAt: users.lastSeenAt,
      createdAt: users.createdAt,
      rewardClaimedAt: users.rewardClaimedAt,
      rewardExpiresAt: users.rewardExpiresAt,
    })
    .from(users)
    .orderBy(desc(users.lastSeenAt))
    .limit(safeLimit);
}

export async function listRecentTransactionsForOwner(limit = 100) {
  const safeLimit = Math.max(1, Math.min(500, Math.round(limit)));
  return db
    .select({
      id: transactions.id,
      transactionId: transactions.transactionId,
      buyerUid: transactions.buyerUid,
      buyerEmail: transactions.buyerEmail,
      itemName: transactions.itemName,
      amountInrPaise: transactions.amountInrPaise,
      paymentMethod: transactions.paymentMethod,
      status: transactions.status,
      createdAt: transactions.createdAt,
    })
    .from(transactions)
    .orderBy(desc(transactions.createdAt))
    .limit(safeLimit);
}



