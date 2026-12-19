import {
  customType,
  pgTable,
  text,
  integer,
  boolean,
  timestamp,
  uuid,
  jsonb,
  uniqueIndex,
} from 'drizzle-orm/pg-core';

const bytea = customType<{ data: Buffer; notNull: false; default: false }>({
  dataType() {
    return 'bytea';
  },
});

export const users = pgTable(
  'users',
  {
    id: text('id').primaryKey(), // Firebase Auth UID
    email: text('email').notNull(),
    username: text('username'), // Unique lowercase handle e.g. apexnovacreator
    displayName: text('display_name').notNull().default('APEXNOVA Explorer'),
    bio: text('bio').notNull().default(''),
    statusNote: text('status_note').notNull().default(''),
    photoUrl: text('photo_url'),
    referralCode: text('referral_code').notNull().unique(),
    referredByUid: text('referred_by_uid'),
    totalOnlineSeconds: integer('total_online_seconds').notNull().default(0),
    lastHeartbeatAt: timestamp('last_heartbeat_at').defaultNow(),
    lastSeenAt: timestamp('last_seen_at').defaultNow(),
    feedbackRating: integer('feedback_rating'),
    feedbackComment: text('feedback_comment'),
    feedbackSubmittedAt: timestamp('feedback_submitted_at'),
    rewardClaimedAt: timestamp('reward_claimed_at'),
    rewardExpiresAt: timestamp('reward_expires_at'),
    bonusCredits: integer('bonus_credits').notNull().default(0),
    studioStrikesCount: integer('studio_strikes_count').notNull().default(0),
    studioBanned: boolean('studio_banned').notNull().default(false),
    studioBannedAt: timestamp('studio_banned_at'),
    studioBanReason: text('studio_ban_reason').notNull().default(''),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [uniqueIndex('users_username_idx').on(table.username)]
);

export const friendships = pgTable(
  'friendships',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    requesterUid: text('requester_uid').notNull(),
    addresseeUid: text('addressee_uid').notNull(),
    status: text('status').notNull().default('pending'), // 'pending' | 'accepted'
    isTrustedByRequester: boolean('is_trusted_by_requester').notNull().default(false),
    isTrustedByAddressee: boolean('is_trusted_by_addressee').notNull().default(false),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('friendships_pair_idx').on(table.requesterUid, table.addresseeUid),
  ]
);

export const socialStories = pgTable('social_stories', {
  id: uuid('id').defaultRandom().primaryKey(),
  authorUid: text('author_uid').notNull(),
  authorName: text('author_name').notNull(),
  authorUsername: text('author_username').notNull().default(''),
  caption: text('caption').notNull().default(''),
  mediaUrl: text('media_url'),
  bgGradient: text('bg_gradient').notNull().default('from-blue-600 via-indigo-600 to-purple-600'),
  trustedOnly: boolean('trusted_only').notNull().default(false),
  viewsCount: integer('views_count').notNull().default(0),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  expiresAt: timestamp('expires_at').notNull(),
});

export const transactions = pgTable('transactions', {
  id: uuid('id').defaultRandom().primaryKey(),
  transactionId: text('transaction_id').notNull().unique(), // 12-digit UTR or 0x EVM Crypto Tx Hash
  paymentMethod: text('payment_method').notNull().default('upi'), // 'upi' | 'crypto'
  intentId: text('intent_id'),
  orderRef: text('order_ref').notNull(),
  buyerUid: text('buyer_uid').notNull(),
  buyerEmail: text('buyer_email').notNull().default(''),
  itemId: text('item_id').notNull(),
  itemName: text('item_name').notNull(),
  amountInrPaise: integer('amount_inr_paise').notNull(),
  currency: text('currency').notNull().default('INR'),
  payoutAccountMasked: text('payout_account_masked').notNull(),
  walletAddress: text('wallet_address'),
  chainName: text('chain_name'),
  tokenSymbol: text('token_symbol'),
  cryptoAmount: text('crypto_amount'),
  status: text('status').notNull().default('pending_owner_confirmation'), // 'completed' | 'pending_owner_confirmation' | 'rejected'
  gatewayStatusNote: text('gateway_status_note').notNull().default(''),
  verifiedBy: text('verified_by'),
  verifiedAt: timestamp('verified_at'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const sharedShowcase = pgTable('shared_showcase', {
  id: uuid('id').defaultRandom().primaryKey(),
  kind: text('kind').notNull().default('prompt'), // 'prompt' | 'chat'
  title: text('title').notNull(),
  description: text('description').notNull().default(''),
  category: text('category').notNull().default('General'),
  promptText: text('prompt_text'),
  messagesJson: jsonb('messages_json').$type<Array<{ role: 'user' | 'assistant'; content: string }>>(),
  authorUid: text('author_uid').notNull(),
  authorName: text('author_name').notNull(),
  likesCount: integer('likes_count').notNull().default(0),
  likedByUids: jsonb('liked_by_uids').$type<string[]>().notNull().default([]),
  viewsCount: integer('views_count').notNull().default(0),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const announcements = pgTable('announcements', {
  id: uuid('id').defaultRandom().primaryKey(),
  title: text('title').notNull(),
  body: text('body').notNull(),
  tag: text('tag').notNull().default('Update'), // 'Update' | 'Release' | 'Event' | 'Maintenance'
  pinned: boolean('pinned').notNull().default(false),
  authorUid: text('author_uid').notNull(),
  authorEmail: text('author_email').notNull(),
  authorName: text('author_name').notNull().default('APEXNOVA Founder'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const chatServers = pgTable(
  'chat_servers',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    name: text('name').notNull(),
    description: text('description').notNull().default(''),
    iconEmoji: text('icon_emoji').notNull().default('🚀'),
    inviteCode: text('invite_code').notNull().unique(),
    ownerUid: text('owner_uid').notNull(),
    ownerName: text('owner_name').notNull(),
    aiCoHostEnabled: boolean('ai_co_host_enabled').notNull().default(true),
    isDirectMessage: boolean('is_direct_message').notNull().default(false),
    dmPairKey: text('dm_pair_key'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [uniqueIndex('chat_servers_dm_pair_idx').on(table.dmPairKey)]
);

export const chatServerMembers = pgTable(
  'chat_server_members',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    serverId: uuid('server_id')
      .notNull()
      .references(() => chatServers.id, { onDelete: 'cascade' }),
    userUid: text('user_uid').notNull(),
    displayName: text('display_name').notNull(),
    role: text('role').notNull().default('member'), // 'owner' | 'member'
    joinedAt: timestamp('joined_at').defaultNow().notNull(),
  },
  (table) => [uniqueIndex('chat_server_members_server_user_idx').on(table.serverId, table.userUid)]
);

export const chatServerMessages = pgTable('chat_server_messages', {
  id: uuid('id').defaultRandom().primaryKey(),
  serverId: uuid('server_id')
    .notNull()
    .references(() => chatServers.id, { onDelete: 'cascade' }),
  senderUid: text('sender_uid').notNull(),
  senderName: text('sender_name').notNull(),
  senderUsername: text('sender_username').notNull().default(''),
  senderKind: text('sender_kind').notNull().default('user'), // 'user' | 'ai' | 'system'
  content: text('content').notNull(),
  mediaUrl: text('media_url'),
  mediaType: text('media_type'), // 'image' | 'video' | 'audio' | 'file' | 'sticker' | 'gif'
  mediaName: text('media_name'),
  mediaSizeBytes: integer('media_size_bytes'),
  reactionsJson: jsonb('reactions_json').$type<Record<string, string[]>>().notNull().default({}),
  replyToMessageId: text('reply_to_message_id'),
  replyToPreview: text('reply_to_preview'),
  stickerPayload: text('sticker_payload'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export interface CreationEndScreenConfig {
  enabled: boolean;
  headline: string;
  ctaLabel: string;
  ctaUrl?: string;
  recommendedCreationId?: string;
  showSubscribeButton?: boolean;
}

export interface CreationComment {
  id: string;
  authorUid: string;
  authorName: string;
  text: string;
  createdAt: string;
}

export const creatorChannels = pgTable('creator_channels', {
  id: uuid('id').defaultRandom().primaryKey(),
  ownerUid: text('owner_uid').notNull(),
  ownerEmail: text('owner_email').notNull().default(''),
  name: text('name').notNull(),
  handle: text('handle').notNull().unique(),
  bio: text('bio').notNull().default(''),
  avatarEmoji: text('avatar_emoji').notNull().default('✨'),
  iconUrl: text('icon_url'),
  avatarUrl: text('avatar_url'),
  bannerUrl: text('banner_url'),
  bannerGradient: text('banner_gradient')
    .notNull()
    .default('from-blue-600 via-violet-600 to-fuchsia-600'),
  category: text('category').notNull().default('AI & Creative'),
  isOfficial: boolean('is_official').notNull().default(false),
  followersCount: integer('followers_count').notNull().default(0),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const channelFollowers = pgTable(
  'channel_followers',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    channelId: uuid('channel_id')
      .notNull()
      .references(() => creatorChannels.id, { onDelete: 'cascade' }),
    followerUid: text('follower_uid').notNull(),
    followerName: text('follower_name').notNull().default('Viewer'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('channel_followers_channel_user_idx').on(table.channelId, table.followerUid),
  ]
);

export const publishedCreations = pgTable('published_creations', {
  id: uuid('id').defaultRandom().primaryKey(),
  channelId: uuid('channel_id')
    .notNull()
    .references(() => creatorChannels.id, { onDelete: 'cascade' }),
  authorUid: text('author_uid').notNull(),
  kind: text('kind').notNull().default('video'), // 'video' | 'game' | 'image' | 'prompt'
  title: text('title').notNull(),
  description: text('description').notNull().default(''),
  category: text('category').notNull().default('General'),
  tagsJson: jsonb('tags_json').$type<string[]>().notNull().default([]),
  mediaUrl: text('media_url'),
  thumbnailUrl: text('thumbnail_url'),
  mediaMimeType: text('media_mime_type'),
  mediaFileName: text('media_file_name'),
  mediaSizeBytes: integer('media_size_bytes'),
  htmlGameCode: text('html_game_code'),
  promptText: text('prompt_text'),
  madeOutsideApex: boolean('made_outside_apex').notNull().default(false),
  endScreenJson: jsonb('end_screen_json').$type<CreationEndScreenConfig | null>(),
  viewsCount: integer('views_count').notNull().default(0),
  likesCount: integer('likes_count').notNull().default(0),
  likedByUids: jsonb('liked_by_uids').$type<string[]>().notNull().default([]),
  commentsJson: jsonb('comments_json').$type<CreationComment[]>().notNull().default([]),
  flagsCount: integer('flags_count').notNull().default(0),
  flaggedByUids: jsonb('flagged_by_uids').$type<string[]>().notNull().default([]),
  moderationStatus: text('moderation_status').notNull().default('approved'), // 'approved' | 'removed'
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const studioModerationStrikes = pgTable('studio_moderation_strikes', {
  id: uuid('id').defaultRandom().primaryKey(),
  userUid: text('user_uid').notNull(),
  creationId: text('creation_id'),
  category: text('category').notNull().default('safety_violation'),
  reason: text('reason').notNull(),
  source: text('source').notNull().default('auto_safety'), // 'auto_safety' | 'community_flag' | 'admin'
  reporterUid: text('reporter_uid'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const pushSubscriptions = pgTable(
  'push_subscriptions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userUid: text('user_uid').notNull(),
    endpoint: text('endpoint').notNull(),
    p256dh: text('p256dh').notNull(),
    auth: text('auth').notNull(),
    deviceLabel: text('device_label').notNull().default('Web / Mobile Device'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [uniqueIndex('push_subscriptions_endpoint_idx').on(table.endpoint)]
);

export const referralSessions = pgTable(
  'referral_sessions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    referrerUid: text('referrer_uid').notNull(),
    inviteeUid: text('invitee_uid').notNull(),
    inviteeName: text('invitee_name').notNull().default('Invited Friend'),
    inviteeEmailHash: text('invitee_email_hash').notNull(),
    inviteeOnlineSeconds: integer('invitee_online_seconds').notNull().default(0),
    inviteeLastSeenAt: timestamp('invitee_last_seen_at').defaultNow().notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('referral_sessions_referrer_invitee_idx').on(table.referrerUid, table.inviteeUid),
    uniqueIndex('referral_sessions_invitee_unique_idx').on(table.inviteeUid),
  ]
);

export const uploadedMediaAssets = pgTable('uploaded_media_assets', {
  filename: text('filename').primaryKey(),
  ownerUid: text('owner_uid').notNull(),
  originalName: text('original_name').notNull(),
  mimeType: text('mime_type').notNull(),
  mediaType: text('media_type').notNull().default('file'),
  sizeBytes: integer('size_bytes').notNull().default(0),
  chunkCount: integer('chunk_count').notNull().default(1),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const uploadedMediaChunks = pgTable(
  'uploaded_media_chunks',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    filename: text('filename')
      .notNull()
      .references(() => uploadedMediaAssets.filename, { onDelete: 'cascade' }),
    chunkIndex: integer('chunk_index').notNull(),
    data: bytea('data').notNull(),
  },
  (table) => [
    uniqueIndex('uploaded_media_chunks_file_idx').on(table.filename, table.chunkIndex),
  ]
);

export const publishedPages = pgTable('published_pages', {
  slug: text('slug').primaryKey(),
  ownerUid: text('owner_uid').notNull(),
  ownerEmail: text('owner_email').notNull().default(''),
  ownerName: text('owner_name').notNull().default('APEXNOVA Creator'),
  title: text('title').notNull(),
  description: text('description').notNull().default(''),
  kind: text('kind').notNull().default('website'),
  htmlContent: text('html_content'),
  mediaUrl: text('media_url'),
  thumbnailUrl: text('thumbnail_url'),
  linkedCreationId: text('linked_creation_id'),
  isPublished: boolean('is_published').notNull().default(true),
  viewsCount: integer('views_count').notNull().default(0),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const creatorRewardClaims = pgTable(
  'creator_reward_claims',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userUid: text('user_uid').notNull(),
    milestoneId: text('milestone_id').notNull(),
    rewardKind: text('reward_kind').notNull().default('gift'), // 'model' | 'credits' | 'trophy' | 'gift'
    bonusCreditsAwarded: integer('bonus_credits_awarded').notNull().default(0),
    unlockedModelId: text('unlocked_model_id'),
    badgeTitle: text('badge_title').notNull().default(''),
    claimedAt: timestamp('claimed_at').defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('creator_reward_claims_user_milestone_idx').on(table.userUid, table.milestoneId),
  ]
);
