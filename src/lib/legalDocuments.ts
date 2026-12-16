import { BRAND_CONFIG } from '../config/brand.ts';
import { TERMS_VERSION } from '../types/apex.ts';

export const LEGAL_EFFECTIVE_DATE = 'December 16, 2026';
export const LEGAL_LAST_UPDATED = 'December 16, 2026';
export const LEGAL_CONTACT_EMAIL = BRAND_CONFIG.contact.email;
export const LEGAL_AGE_RATING = '13+';
export const LEGAL_PUBLIC_PRIVACY_URL = 'https://apexnova-ai.ai.studio/privacy';
export const LEGAL_PUBLIC_TERMS_URL = 'https://apexnova-ai.ai.studio/terms';
export const LEGAL_PUBLIC_DELETION_URL = 'https://apexnova-ai.ai.studio/delete-account';
export const LEGAL_ANDROID_PACKAGE = 'ai.apexnova.app';

export interface LegalClause {
  label: string;
  detail: string;
}

export interface LegalLink {
  label: string;
  href: string;
}

export interface LegalSection {
  id: string;
  number: string;
  title: string;
  summary: string;
  paragraphs: string[];
  bullets?: string[];
  clauses?: LegalClause[];
  externalLinks?: LegalLink[];
}

export interface ThirdPartyDisclosureRow {
  service: string;
  dataSent: string;
  purpose: string;
  avoidable: string;
}

export interface StorageLocationRow {
  location: string;
  dataStored: string;
  retentionAndRemoval: string;
}

export const PRIVACY_AT_A_GLANCE: Array<{ topic: string; summary: string }> = [
  {
    topic: 'Feature-Dependent Processing',
    summary:
      'Use Offline Edge AI locally with zero server traffic (including offline salted PBKDF2 Founder verification), Guest Mode (100 questions/UTC day via a signed HttpOnly cookie), or optional Google Sign-In with Firebase Firestore sync.',
  },
  {
    topic: 'All 14 Google Workspace Apps (Limited Use)',
    summary:
      'Optional client-side OAuth connects Google Drive, Sheets, Gmail, Calendar, Docs, Slides, Tasks, Chat, Forms, Keep, Meet, Contacts, Picker & Classroom. Access tokens stay strictly in browser RAM, wipe on sign-out, require confirmation before writes, and are NEVER used to train AI models.',
  },
  {
    topic: 'AI Providers (OpenRouter Primary, Gemini, OpenAI), Lyria 3 Songs & BYOK Vault',
    summary:
      'OpenRouter is ApexNova AI’s primary multi-model provider, with Google Gemini (including Lyria 3 for AI songs) and OpenAI as independent alternatives. Owner, Guest, and user BYOK keys are strictly separated server-side with separate per-provider guest quotas. Remembered BYOK keys are stored in an AES-256-GCM encrypted server vault until you delete them.',
  },
  {
    topic: 'Google Play Billing Exclusivity & Ads',
    summary:
      'All in-app digital subscriptions, passes, and credit packs route exclusively through Google Play Billing (Native Play Billing v7.1.1 & Digital Goods API). Web builds have zero third-party ad SDKs; free Android builds integrate AdMob + UMP Consent.',
  },
  {
    topic: 'Age Rating (13+) & AI Safety',
    summary:
      'Intended for users aged 13 and older. Built-in safety filters block sexual, violent, illegal, and self-harm requests, and every AI reply includes a 1-tap Report/Flag control.',
  },
  {
    topic: 'Transparent Data Deletion',
    summary:
      'Settings > Delete My Data instantly wipes local browser/device storage and signs out; Disconnect revokes Workspace memory tokens; Trust Centre deletes synced Firestore items; email apexnovagames.offic@gmail.com for full server/account deletion.',
  },
];

export const PRIVACY_THIRD_PARTY_TABLE: ThirdPartyDisclosureRow[] = [
  {
    service: 'Google Firebase Authentication & Cloud Firestore',
    dataSent:
      'Google sign-in tokens, Firebase UID, email, verification status, display name, photo URL; signed-in settings, conversations, messages, projects, memories, saved prompts, planner tasks, feedback, shop orders, entitlements, and shared conversation snapshots.',
    purpose: 'Optional account authentication, ID token verification, cloud workspace sync, feedback, and shop order persistence.',
    avoidable: 'Yes — use Offline Edge AI or Guest Mode without signing in.',
  },
  {
    service: 'OpenRouter API (openrouter.ai — Primary Multi-Model Provider)',
    dataSent:
      'Prompts, recent conversation history, mode/system instructions, enabled memories, extracted document text or vision-compatible image attachments (only when the selected model supports image input), and your BYOK OpenRouter key (x-user-openrouter-key) when BYOK is enabled. Platform Guest Mode uses a dedicated shared Guest OpenRouter key that is strictly separated from the platform owner’s private key.',
    purpose:
      'Primary AI text, reasoning, coding, analysis, and live multi-model routing across 200+ OpenRouter catalog models, plus live model catalogue discovery (/api/v1/models) and BYOK key validation.',
    avoidable: 'Yes — switch to Google Gemini, OpenAI, or Offline Edge AI instead.',
  },
  {
    service: 'Google Gemini API & Google Lyria 3 (Google GenAI Server SDK)',
    dataSent:
      'Prompts, recent conversation history, mode/system instructions, enabled memories, extracted document text or images, Live Voice audio streams, AI song prompts/custom lyrics/inspiration images for Lyria 3 Pro & Clip, optional Google Search grounding queries, and your BYOK Gemini key when used.',
    purpose: 'Independent Gemini AI text/multimodal engine, grounded research, Live Voice, and AI song/music generation (Lyria 3).',
    avoidable: 'Yes — use OpenRouter, OpenAI, or Offline Edge AI / Offline Synth Composer instead.',
  },
  {
    service: 'Google Workspace APIs (All 14 Apps: Drive, Sheets, Gmail, Calendar, Docs, Slides, Tasks, Chat, Forms, Keep, Meet, Contacts, Picker & Classroom)',
    dataSent:
      'Client-side OAuth access token (held strictly in browser RAM, never stored in localStorage/sessionStorage or our database) and only the specific read/search/write requests you trigger inside the Google Workspace Hub.',
    purpose: 'Viewing, searching, creating, and managing your own Google Workspace files, emails, events, spreadsheets, notes, meetings, contacts, and classroom courses at your explicit instruction.',
    avoidable: 'Yes — 100% opt-in. Disconnect anytime in Google Workspace Hub or at myaccount.google.com/permissions.',
  },
  {
    service: 'OpenAI API (api.openai.com)',
    dataSent:
      'Prompts, recent conversation history, instructions, enabled memories, extracted attachment text, and your BYOK OpenAI key (or dedicated platform OpenAI guest key when configured).',
    purpose: 'Independent OpenAI provider for GPT-4.1, GPT-4.1 Mini, GPT-4o Mini, and o3-mini, plus BYOK OpenAI key validation.',
    avoidable: 'Yes — do not select OpenAI models or connect an OpenAI API key.',
  },
  {
    service: 'Google Cloud SQL (PostgreSQL)',
    dataSent:
      'Signed-in user profiles (@username, bio, status note, presence timestamps), friendships, social stories, Multiplayer Server/DM messages, Creator Studio channels/uploads/strikes, billing ledgers, referral sessions (with SHA-256 invitee email hashes), and Web Push subscriptions.',
    purpose: 'Relational persistence for social, Multiplayer Hub, ApexNova Studio, billing ledgers, referrals, and push alerts.',
    avoidable: 'Only populated when you sign in and use those features.',
  },
  {
    service: 'Google Maps Platform (Maps JavaScript & Places API)',
    dataSent: 'Map viewport queries, place search terms, and optional browser coordinates if you grant location permission.',
    purpose: 'Rendering live interactive maps, place cards, and Maps Explorer inside ApexNova AI.',
    avoidable: 'Yes — do not open Maps Explorer, use /map, or grant geolocation.',
  },
  {
    service: 'Google Play Billing (Play Billing v7.1.1 & Digital Goods API) & Play Developer API',
    dataSent: 'Google Play purchase tokens, product SKUs, order IDs, and package name (ai.apexnova.app).',
    purpose: 'Exclusive billing processor for all in-app subscriptions, passes, and packs, verified server-side via Google Play Developer API.',
    avoidable: 'Yes — only used if you subscribe or purchase an optional pass/pack.',
  },
  {
    service: 'Google AdMob & Google UMP Consent SDK (Android Free Tier)',
    dataSent: 'Android Advertising ID (AD_ID), app/device diagnostics, and GDPR/CCPA consent signals on the free Android tier.',
    purpose: 'Consent collection and free-tier ad serving (adaptive banner / optional rewarded boosts) inside the Android build.',
    avoidable: 'Yes — not loaded on web builds, and disabled for paid subscribers and owner accounts on Android.',
  },
  {
    service: 'GitHub OAuth & REST API',
    dataSent: 'OAuth code/token (held in server memory up to 7 days), repository/branch metadata, and Studio files you pull or push.',
    purpose: 'Optional Studio IDE GitHub repository sync and the official GitHub Repository Lookup plugin.',
    avoidable: 'Yes — only used if you explicitly connect GitHub or run that plugin.',
  },
  {
    service: 'Wikipedia & Wikimedia Commons APIs',
    dataSent: 'Sanitized search keyword terms from our backend.',
    purpose: 'Retrieving relevant public reference thumbnail images for inline visual cards.',
    avoidable: 'Triggered only when inline web image enrichment runs on online answers.',
  },
  {
    service: 'Public STUN Servers (Google STUN) & Optional TURN Relay',
    dataSent: 'Client IP addresses and WebRTC ICE network candidates (and encrypted media relay only if a TURN server is configured).',
    purpose: 'Establishing peer-to-peer WebRTC voice and video calls inside Multiplayer Hub.',
    avoidable: 'Yes — only used when you start or join a voice/video call.',
  },
  {
    service: 'Public EVM Blockchain RPC Nodes (publicnode.com)',
    dataSent: 'Submitted 0x blockchain transaction hash (eth_getTransactionReceipt lookup).',
    purpose: 'Verifying optional self-custody Web3 crypto payments on-chain.',
    avoidable: 'Yes — only used if you choose Web3 crypto checkout.',
  },
  {
    service: 'Browser Push Services (Google FCM, Mozilla Push, Apple Push)',
    dataSent: 'Encrypted Web Push notification payloads sent to your registered browser push endpoint.',
    purpose: 'Delivering opt-in background alerts for AI completions, messages, calls, and announcements.',
    avoidable: 'Yes — only used if you explicitly grant notification permission and subscribe.',
  },
  {
    service: 'Public RSS News Feeds (Google News RSS)',
    dataSent: 'Topic category or optional search keyword entered inside Latest Live News (no user identity, account ID, or chat history).',
    purpose: 'Fetching public live news headlines and article links inside the News Briefing modal.',
    avoidable: 'Yes — do not open Latest Live News.',
  },
  {
    service: 'Approved External Plugin Webhook Hosts',
    dataSent: 'Only the input you submit to that plugin (plus any credential you saved for that plugin), sent over HTTPS to declared allowlisted hosts.',
    purpose: 'Executing third-party webhook plugins you intentionally invoke in Community Hub.',
    avoidable: 'Yes — do not install or run external webhook plugins.',
  },
];

export const PRIVACY_STORAGE_MATRIX: StorageLocationRow[] = [
  {
    location: 'Local Browser & Device Storage (localStorage, sessionStorage, IndexedDB, Service Worker Cache)',
    dataStored:
      'Guest chats/projects/memories/prompts/planner tasks, UI settings & themes, Studio IDE files & checkpoints, saved answers, uploaded doc summaries, opt-outable local analytics, remembered local BYOK API keys, offline PBKDF2 Founder unlock session flag, Firebase Auth IndexedDB state, and Service Worker offline caches (up to 25 recent chats / 80 messages with API-key/Bearer redaction; private /api/* routes excluded). Google Workspace OAuth access tokens are NEVER stored in localStorage, sessionStorage, or IndexedDB — they stay strictly in ephemeral browser RAM.',
    retentionAndRemoval:
      'Persists on your device until cleared. Google Workspace RAM tokens clear immediately on page reload, Disconnect, or Sign Out. Private offline Service Worker chat caches clear automatically on sign-out. Settings > Delete My Data wipes all localStorage, sessionStorage, IndexedDB, CacheStorage, and local API keys immediately.',
  },
  {
    location: 'Firebase Cloud Firestore (Database: ai-studio-4ead8a4e-8ed0-4089-8387-8c27411e354e)',
    dataStored:
      'Signed-in /users/{uid} settings, projects, conversations, messages, memories, prompts, planner_tasks; /feedback submissions; /shop_config & /shop_items; /shop_orders; /user_entitlements; and public read-only /shared_conversations snapshots.',
    retentionAndRemoval:
      'Synced workspace collections can be deleted in-app via Trust Centre > Deletion Controls or individually. Root user settings, feedback, orders, entitlements, and shared links require individual removal or an email deletion request to apexnovagames.offic@gmail.com.',
  },
  {
    location: 'Google Cloud SQL (PostgreSQL Backend Database)',
    dataStored:
      'users, friendships, social_stories, transactions (UPI UTR & Web3 tx hashes), shared_showcase, announcements, chat_servers, chat_server_members, chat_server_messages, creator_channels, channel_followers, published_creations, studio_moderation_strikes, push_subscriptions, and referral_sessions.',
    retentionAndRemoval:
      'Retained until deleted individually (e.g., Studio creations, push unsubscribe) or processed via an email deletion request to apexnovagames.offic@gmail.com (subject to fraud, moderation, and legal record retention).',
  },
  {
    location: 'Backend Server Files & Uploaded Media Disk Storage',
    dataStored:
      'Daily guest quota counters (pruned after 4 UTC days), AES-256-GCM encrypted BYOK key vault, comms state (privacy prefs, blocks, mutes, read receipts, reports [cap 500], call history [cap 1,000]), community hub catalog/credentials/audit [cap 500], contact inquiries [cap 500], server shared links [cap 500], payment intents [cap 1,000] & used UTR ledger, SHA-256 Play Billing receipts, owner 2FA hashes, and uploaded media files (up to 150 MB).',
    retentionAndRemoval:
      'BYOK vaulted keys and plugin credentials can be deleted immediately in Settings/Community Hub. Other server records and uploaded media files are removed upon individual deletion (where supported) or via an email request to apexnovagames.offic@gmail.com.',
  },
  {
    location: 'Ephemeral Server Memory (Non-Persistent)',
    dataStored:
      'Rate-limiting IP buckets, rewarded-ad daily claim tracker, GitHub OAuth session tokens (7-day TTL), 15-minute Wikimedia image query cache, and anonymous aggregate AI safety flag category counts.',
    retentionAndRemoval:
      'Automatically cleared when TTL windows expire or when the server process restarts.',
  },
];

export const PRIVACY_POLICY_SECTIONS: LegalSection[] = [
  {
    id: 'overview-scope',
    number: '01',
    title: 'Overview, Scope & Platform Coverage',
    summary:
      'Which ApexNova AI apps, websites, store builds, and operating modes are covered by this Privacy Policy.',
    paragraphs: [
      `This Privacy Policy explains in clear, verifiable detail how ${BRAND_CONFIG.productName} ("ApexNova AI," "we," "us," or "our") collects, generates, transmits, stores, uses, shares, and deletes information when you access or use our web application, official website, embedded HTML5 distributions (including itch.io), static hosting deployments (including Netlify, Vercel, and Cloudflare), desktop wrappers (Windows / Electron / MSIX), Microsoft Teams app, and Android application (${LEGAL_ANDROID_PACKAGE}).`,
      'ApexNova AI is a modular platform. We do not collect every category of data from every user. What data is processed depends entirely on which features you choose to activate—such as Offline Edge AI, Guest Mode, Google Sign-In, Bring Your Own Key (BYOK), Live Voice, Maps Explorer, Multiplayer Servers, ApexNova Studio, Community Hub, or Shop & Billing.',
    ],
    clauses: [
      {
        label: 'Official Privacy Contact',
        detail: `All privacy inquiries, data access requests, copyright/safety notices, and account deletion requests are handled through our official email address: ${LEGAL_CONTACT_EMAIL}.`,
      },
      {
        label: 'Separate Legal Documents',
        detail: `This Privacy Policy (${LEGAL_PUBLIC_PRIVACY_URL}) is maintained separately from our Terms of Service (${LEGAL_PUBLIC_TERMS_URL}) and our Account & Data Deletion instructions (${LEGAL_PUBLIC_DELETION_URL}).`,
      },
    ],
  },
  {
    id: 'offline-guest-mode',
    number: '02',
    title: 'Offline Edge AI Mode & Guest Mode (No Account Required)',
    summary:
      'How ApexNova AI operates when you use it offline or as a guest without signing in.',
    paragraphs: [
      'You can open and use ApexNova AI without registering an account or entering a personal API key.',
    ],
    clauses: [
      {
        label: 'Offline Edge AI Workspace',
        detail:
          'When your device is disconnected from the internet or you toggle Offline AI Mode, built-in offline math, unit conversion, coding templates, and cached conversation recall run locally inside your browser without transmitting prompts to our servers or third-party AI providers.',
      },
      {
        label: 'Guest Mode & Separate Per-Provider Daily Quotas',
        detail:
          'Online Guest Mode lets you start chatting immediately without logging in or entering an API key, with separate daily guest quota tracking per AI provider (OpenRouter, Google Gemini, and OpenAI). To enforce daily allowances and abuse protection reliably across page reloads, our backend issues an HMAC-signed, HTTP-only functional cookie named apexnova_guest_session (30-day Max-Age) and stores daily counters pruned after 4 UTC days. Guest OpenRouter traffic uses a dedicated shared guest credential and NEVER accesses the platform owner’s private OpenRouter key.',
      },
      {
        label: 'Guest Workspace Storage vs. AI Transmission',
        detail:
          'In Guest Mode, your conversations, projects, saved prompts, memories, planner tasks, and settings remain stored locally in your browser. However, any prompt, attachment, or voice request you submit while online is transmitted over HTTPS to our backend and forwarded strictly to your selected AI provider (OpenRouter by default, or Google Gemini / OpenAI when selected)—with zero silent cross-provider switching.',
      },
    ],
  },
  {
    id: 'accounts-profiles',
    number: '03',
    title: 'Account Sign-In, User Profiles & Administrative Security',
    summary:
      'Information processed when you optionally sign in with Google (Firebase Authentication) or customize your social profile.',
    paragraphs: [
      'Signing in with Google is optional and enables cross-device cloud sync, Multiplayer Servers, Friends, Creator Studio publishing, Community Hub submissions, and verified purchases.',
    ],
    clauses: [
      {
        label: 'Google Sign-In via Firebase Authentication',
        detail:
          'When you sign in with Google, Firebase Authentication provides us with your Firebase User ID (UID), email address, email verification status, display name, profile photo URL, and authentication provider metadata. Browser authentication persistence uses IndexedDB and explicit session flags in browser storage.',
      },
      {
        label: 'Profile, Presence & Referral Records',
        detail:
          'Signed-in users are mirrored in our PostgreSQL users table with their UID, email, optional unique lowercase @username, display name, bio, status note, photo URL, referral code, inviter UID, cumulative online activity seconds, last heartbeat/last seen timestamps, bonus credits, reward timestamps, feedback snapshot, and ApexNova Studio moderation strike/ban status. Referral tracking records a SHA-256 hash of an invited user’s email address rather than storing raw invitee emails in referral session rows.',
      },
      {
        label: 'Owner 2-Step Verification & Offline/Online Founder Access',
        detail:
          'Protected administrative accounts that enable 2-Step Verification or Founder Code access store scrypt-hashed PINs, TOTP setup secrets, hashed recovery codes, and failed attempt timestamps on the backend, along with a signed HTTP-only cookie (apexnova_founder_session, 12-hour TTL). When offline, Founder Code verification uses local salted PBKDF2-SHA256 cryptographic hashing without storing any plaintext secret.',
      },
    ],
  },
  {
    id: 'workspace-memory-planner',
    number: '04',
    title: 'Conversations, Projects, Memories, Saved Prompts & Calm Planner',
    summary:
      'Workspace data created as you chat, organize projects, enable memory, or schedule tasks.',
    paragraphs: [
      'Depending on whether you are in Guest Mode (browser-local) or signed in (synced to Firebase Cloud Firestore under your isolated /users/{userId} path), ApexNova AI stores:',
    ],
    bullets: [
      'Conversations and messages: titles, pinned status, selected AI mode/model, message text (up to 120,000 characters per synced message), web source citations, chart specifications, thinking notes, and attachment metadata (file name, MIME type, size, and summary).',
      'Projects and Workspace Hub assets: project names, descriptions, custom instructions, color labels, Studio IDE files and checkpoints, saved answers, uploaded document excerpts, research reports, brainstorming cards, and checklists.',
      'Conversation Memory (optional): workflow preferences, facts, project context, and style notes extracted when Memory is turned on. Built-in filtering is designed to exclude passwords, API keys, financial account numbers, and sensitive personal IDs. You can pause, disable, inspect, edit, or delete memories anytime in Settings or Trust Centre.',
      'Saved Prompts and Calm Planner tasks: prompt titles/templates, task titles, notes, dates, start times, durations, buffer intervals, energy levels, categories, and completion status.',
      'Pre-Send PII Privacy Shield (optional): when enabled in Trust Centre, runs locally in your browser before prompts leave your device to detect and redact common API key prefixes, private PEM blocks, payment card patterns, and certain national ID formats.',
    ],
  },
  {
    id: 'ai-requests-files',
    number: '05',
    title: 'AI Requests, Document Parsing, Web Grounding & Maps',
    summary:
      'Exactly what happens when you send prompts, attach files, search the web, or open Maps Explorer.',
    paragraphs: [
      'To generate online AI responses, your active prompt, recent conversation history, active mode configuration, custom/project instructions, enabled memories, and any attached documents or images are transmitted over HTTPS to our backend API routes.',
    ],
    clauses: [
      {
        label: 'Uploaded Document & Spreadsheet Parsing',
        detail:
          'Documents you attach to chat or Workspace Hub (PDF, DOCX, XLSX, CSV, TXT, Markdown, JSON, and code files) are parsed on our backend in memory (using mammoth for DOCX, xlsx for spreadsheets, and text/PDF extractors) so the extracted content can be passed to your chosen AI model.',
      },
      {
        label: 'OpenRouter (Primary), ApexNova Max Auto-Switch, Google Gemini & OpenAI Transmission',
        detail:
          'ApexNova AI routes primary requests from our server to OpenRouter (https://openrouter.ai/api/v1) using the model you select or ApexNova Max / Founder-only ApexNova Max 2 automatic task routing across our live catalog. Owner failover OpenRouter credentials are strictly isolated from dedicated Guest OpenRouter keys. When you explicitly choose Google Gemini (including Nano Banana 3 visuals, Genie 4 interactive worlds, Deep Research, Decisions scoring, or Semantic Embeddings) or OpenAI, requests are routed directly to those providers with no silent cross-provider switching.',
      },
      {
        label: 'Web Search Grounding, Live News RSS & Inline Reference Images',
        detail:
          'When web search grounding is active (e.g., Research Mode), query context is processed via Google Gemini with Google Search grounding to return clickable citations. When you open Latest Live News, our backend fetches public Google News RSS feeds using only your selected topic or search keyword without transmitting your identity or chat history. For visual enrichment, our backend may send sanitized search keywords to Wikipedia and Wikimedia Commons APIs (cached in server memory for 15 minutes) to display public reference thumbnails.',
      },
      {
        label: 'AI Song & Music Generation (Google Lyria 3)',
        detail:
          'When you create a song in AI Song Studio using Google Lyria 3 Pro or Lyria 3 Clip, your song title, style prompt, custom lyrics (if provided), genre, mood, BPM, and optional inspiration photo are transmitted over HTTPS to our backend and forwarded to Google’s Lyria 3 API solely to generate your audio track and synced lyrics. Our server also checks your verified subscription entitlement to stamp the correct Personal Use vs. Sovereign Max Commercial license certificate. When using Offline Synth Composer, composition runs locally with zero external API calls.',
      },
      {
        label: 'Google Maps Explorer & Inline Map Cards',
        detail:
          'When you use Maps Explorer, /map commands, or inline chat maps, place queries and map viewport requests are sent to Google Maps Platform (Maps JavaScript API & Places API). Browser geolocation is never accessed unless you explicitly grant location permission.',
      },
    ],
  },
  {
    id: 'google-workspace-limited-use',
    number: '05B',
    title: 'Google Workspace Integrations (All 14 Apps) & Google API Limited Use Policy',
    summary:
      '100% honest disclosure of how ApexNova AI accesses your optional Google Workspace apps, keeps OAuth tokens strictly in RAM, and complies with Google’s Limited Use requirements.',
    paragraphs: [
      'ApexNova AI optionally connects with all 14 Google Workspace services inside the Google Workspace Hub: Google Drive, Google Sheets, Gmail, Google Calendar, Google Docs, Google Slides, Google Tasks, Google Chat, Google Forms, Google Keep, Google Meet, Google Contacts (People API), Google Picker, and Google Classroom.',
      'ApexNova AI’s use and transfer to any other app of information received from Google APIs strictly adheres to the Google API Services User Data Policy, including the Limited Use requirements.',
    ],
    clauses: [
      {
        label: 'Client-Side OAuth Only & RAM-Only Access Tokens',
        detail:
          'Google Workspace OAuth runs strictly client-side via Google Sign-In popup. Your Google Workspace OAuth access token is held ONLY in volatile browser memory (RAM) for your active session—it is NEVER written to localStorage, sessionStorage, cookies, Firebase Firestore, PostgreSQL, or our server disk—and is automatically wiped when you click Disconnect, sign out, or close/reload the tab.',
      },
      {
        label: 'Zero AI Model Training & Zero Selling of Workspace Data',
        detail:
          'We NEVER sell, rent, advertise against, or use your Google Drive files, Gmail messages, Calendar events, Sheets, Docs, Slides, Tasks, Chat messages, Forms, Keep notes, Meet links, Contacts, or Classroom data to train generalized AI or machine-learning models. Workspace data is fetched directly from Google APIs to your browser only when you explicitly request it, and is sent to an AI chat prompt ONLY if you click "Use in AI Chat".',
      },
      {
        label: 'Mandatory Confirmation Before Any Write, Send, or Delete Action',
        detail:
          'Before ApexNova AI creates a file, sends an email, schedules a calendar event, posts a chat/classroom message, adds a contact/task/note, creates a Meet link, or moves a Drive file to Trash, the app displays an explicit in-app confirmation modal summarizing the exact action and requires your direct approval.',
      },
      {
        label: 'Instant Revocation Anytime',
        detail:
          'You can disconnect Google Workspace inside the Workspace Hub at any time to immediately wipe the in-memory OAuth token, and you can revoke ApexNova AI’s Google permissions permanently at https://myaccount.google.com/permissions.',
      },
    ],
    externalLinks: [
      {
        label: 'Google API Services User Data Policy (Limited Use)',
        href: 'https://developers.google.com/terms/api-services-user-data-policy',
      },
      {
        label: 'Manage & Revoke Google Account Permissions',
        href: 'https://myaccount.google.com/permissions',
      },
    ],
  },
  {
    id: 'byok-api-keys',
    number: '06',
    title: 'Bring Your Own Key (BYOK), Credential Isolation & Encrypted Key Vault',
    summary:
      'Accurate technical disclosure of how personal OpenRouter, Gemini, and OpenAI API keys are isolated, transmitted, cached, and encrypted.',
    paragraphs: [
      'ApexNova AI lets you optionally enter your own personal OpenRouter, Google Gemini, or OpenAI API key so requests run strictly against your own provider account and quota. Platform owner keys, platform guest keys, and personal BYOK keys are strictly isolated server-side and never mixed.',
    ],
    clauses: [
      {
        label: 'HTTPS Backend Proxy Transmission & Zero Mixing',
        detail:
          'Personal OpenRouter, Gemini, and OpenAI API keys are NOT embedded in public bundles or shared with other users. Each BYOK validation and chat request transmits your key over HTTPS in a dedicated request header (x-user-openrouter-key, x-user-gemini-key, or x-user-openai-key) to our backend proxy, which creates an ephemeral per-request upstream call without logging the key or falling back to platform or owner keys.',
      },
      {
        label: 'Session-Only vs. Remembered Local Storage',
        detail:
          'If you leave "Remember on device" unchecked, your key stays strictly in browser RAM for the current tab session. If you check "Remember on device," it is stored in your browser’s localStorage (apexnova_user_openrouter_key / apexnova_user_api_key / apexnova_user_openai_key).',
      },
      {
        label: 'AES-256-GCM Encrypted Server-Side Vault (Signed-In Users)',
        detail:
          'When you are signed in with your account and choose to remember your OpenRouter, Gemini, or OpenAI API key, ApexNova AI also stores that key on our backend in an AES-256-GCM encrypted key vault (data/user-api-keys-vault.json), isolated strictly by your Firebase UID, so your key persists across sign-outs and devices.',
      },
      {
        label: 'Instant Key Removal',
        detail:
          'Removing your OpenRouter, Gemini, or OpenAI key inside Settings immediately clears browser memory/localStorage and sends an authenticated DELETE /api/user/api-keys/:provider request to purge the key from the encrypted server-side vault.',
      },
    ],
  },
  {
    id: 'voice-camera-calls',
    number: '07',
    title: 'Voice Dictation, Live Voice, Camera & WebRTC Voice/Video Calls',
    summary:
      'How audio, video, network signaling, and call logs work when you activate optional voice or calling features.',
    paragraphs: [
      'Microphone and camera permissions are strictly opt-in and are never activated passively in the background.',
    ],
    clauses: [
      {
        label: 'Voice Dictation, Smart Voice Cleanup & Read Aloud',
        detail:
          'Microphone audio is captured only while you press the dictation or voice button. Smart Voice Cleanup, Personal Dictionary casing rules, and Sensitive Input Lock (auto-pausing cleanup when a password/key field is focused) process your dictated transcript locally in your browser before sending any prompt. Read-aloud uses your browser’s native speech synthesis or server-assisted speech output when requested.',
      },
      {
        label: 'Live Voice Mode & Live Speech Translation (WebSocket to Gemini Live)',
        detail:
          'When you start a Live Voice or Live Speech Translator session, microphone audio is streamed over a WebSocket connection (/ws/live) through our backend bridge to the Google Gemini Live API, which streams back real-time synthesized voice and text transcripts.',
      },
      {
        label: 'Camera Visual Capture',
        detail:
          'Camera access is requested only when you capture a photo for visual AI analysis or turn on your camera during a Multiplayer Hub video call.',
      },
      {
        label: 'WebRTC Voice/Video Calls & Call History',
        detail:
          'Multiplayer calls use peer-to-peer WebRTC coordinated by our authenticated WebSocket signaling server and public STUN servers (such as stun.l.google.com:19302) or an optional configured TURN relay. Establishing WebRTC connections requires exchanging IP addresses and ICE candidates. Our backend also stores call history metadata (call ID, server ID, caller UID, participant UIDs, video enabled flag, call status, start/answer/end timestamps, and duration; capped at 1,000 recent entries).',
      },
    ],
  },
  {
    id: 'social-studio-public',
    number: '08',
    title: 'Multiplayer Servers, Social Features, Shared Links & ApexNova Studio',
    summary:
      'What is stored when you message others, create channels, upload media, or publish public/unlisted content.',
    paragraphs: [
      'ApexNova AI includes optional social, messaging, and creator-publishing features. Please remember that content you choose to publish publicly or share via link can be viewed by others.',
    ],
    clauses: [
      {
        label: 'Multiplayer Servers, Direct Messages & Stories',
        detail:
          'Messages, replies, emoji reactions, stickers, server memberships, invite codes, server avatars, mute settings, read receipts, friend lists, trusted-friend flags, blocked user lists, comms notification preferences, and expiring social stories are stored in our PostgreSQL database and backend communications state file.',
      },
      {
        label: 'Uploaded Media Files (Up to 150 MB)',
        detail:
          'Images, videos, audio files, and documents uploaded to chat servers, stories, or ApexNova Studio are stored on backend server disk storage (/api/uploads/media) with strict filename/MIME validation and path-traversal guards.',
      },
      {
        label: 'Shared Conversations & Shared Showcase',
        detail:
          'Creating a share link saves a read-only conversation snapshot (title, mode, model, and messages—excluding your email address) in Firestore and/or our backend share store (capped at 500 entries with SHA-256 revoke token hashes) accessible to anyone with the link until revoked. Prompts or chats you publish to Shared Showcase are publicly visible with your display name, likes, and views.',
      },
      {
        label: 'ApexNova Studio Channels, Deep Links, Promotions & Moderation Strikes',
        detail:
          'Creator channels (handle, name, bio, avatar, follower counts) and published creations (videos, HTML5 games, images, audio, documents, code, prompts, thumbnails, comments, likes, views, shareable /videos/:id links, and creator-selected promotion boosts) are stored in PostgreSQL and displayed publicly. Personalization settings such as custom chat wallpapers (compressed locally), custom accent colors, app icon styles, pinned social chats, and custom reaction sets stay in your browser preferences (or your signed-in settings). Every Studio submission undergoes server-side safety screening; policy flags and strike records are stored to enforce our 8-strike Studio ban.',
      },
    ],
  },
  {
    id: 'plugins-github',
    number: '09',
    title: 'Community Hub Plugins, Custom Assistants & GitHub Sync',
    summary:
      'Data handling for user-built plugins, custom assistants, encrypted plugin tokens, and optional GitHub integration.',
    paragraphs: [
      'If you create, install, save, review, or execute items in Community Hub or connect GitHub inside Studio IDE:',
    ],
    clauses: [
      {
        label: 'Plugins, Assistants & Audit Logs',
        detail:
          'Submitted plugin manifests, custom assistant instructions, uploaded knowledge file excerpts, visibility settings (private, unlisted, or public), install/save lists, reviews, abuse reports, and a rolling moderation audit log (last 500 events) are stored on our backend.',
      },
      {
        label: 'Encrypted Plugin Credentials & SSRF Sandbox',
        detail:
          'If a plugin supports a personal API token and you save one, it is encrypted at rest with AES-256-GCM in data/community-vault.json, isolated strictly per user ID and plugin ID, and never returned in plaintext to the browser. Webhook plugins only send your submitted input over HTTPS to declared, non-private hosts validated against SSRF protections.',
      },
      {
        label: 'Optional GitHub OAuth Integration',
        detail:
          'Connecting GitHub in Studio IDE requests GitHub OAuth scopes (repo and read:user), sets an HTTP-only cookie (apexnova_gh_sid), and holds your GitHub access token and basic profile in server memory only (up to 7 days, or until you disconnect or the server restarts) to list, pull, create, or push repositories on your command.',
      },
    ],
  },
  {
    id: 'feedback-contact-reports',
    number: '10',
    title: 'Feedback, Contact Form Inquiries & Safety / Abuse Reports',
    summary:
      'How support messages, ratings, and moderation reports are recorded and reviewed.',
    paragraphs: [
      'When you contact us or submit a report, we process only the information needed to respond, improve safety, or enforce platform rules:',
    ],
    bullets: [
      'In-App Feedback: stores your user ID, name, email, category, star rating, subject, message, page context, and review status in Firebase Firestore (readable by you and verified APEXNOVA administrators). You may also opt to launch your email app to send a copy directly to apexnovagames.offic@gmail.com.',
      'Website Contact Form: stores your submitted name, email, subject, message, status, and timestamps on our backend (capped at 500 recent inquiries) strictly for administrative response.',
      '1-Tap AI Output Flag/Report: sends only the selected issue category (inaccurate, harmful, offensive, privacy, or other) to increment an anonymous in-memory aggregate counter—no prompt text, AI message content, or user identity is attached.',
      'Community, Studio & Comms Abuse Reports: store the reporter ID, reported content/user ID, reason, and details so moderators can investigate and act.',
    ],
  },
  {
    id: 'payments-billing',
    number: '11',
    title: 'Payments, Subscriptions & Google Play Billing Exclusivity',
    summary:
      'Financial and entitlement records processed exclusively through Google Play Billing.',
    paragraphs: [
      'ApexNova AI never collects or stores your credit card numbers, debit card CVVs, UPI PINs, bank passwords, or crypto private keys/seed phrases. All in-app digital subscriptions, passes, and credit packs are billed exclusively through Google Play Billing.',
    ],
    clauses: [
      {
        label: 'Google Play Billing (Native Play Billing v7.1.1 & Digital Goods API)',
        detail:
          'All digital subscriptions (Monthly with 30-day free trial, or Yearly 12-month upfront at 14% off with no free trial), passes, and consumable packs are processed exclusively via Google Play Billing (Native Android Play Billing Library v7.1.1 and W3C Digital Goods API for Google Play TWA/ChromeOS). Our backend verifies receipts with the Google Play Developer API and stores SHA-256 hashed purchase tokens (for replay protection), product SKUs, order IDs, and verified entitlement states linked to your Firebase UID.',
      },
      {
        label: 'Legacy Historical Audit Ledgers',
        detail:
          'Direct UPI and Web3 crypto buyer checkout have been retired from the in-app Shop to maintain strict Google Play Payments Policy compliance. Any historical transaction records created prior to this change may be retained in encrypted audit ledgers strictly for reconciliation, anti-fraud, or legal compliance.',
      },
    ],
  },
  {
    id: 'analytics-ads-permissions',
    number: '12',
    title: 'Analytics, Advertising (Web vs. Android) & Device Permissions',
    summary:
      'Clear separation between web privacy behavior, Android free-tier AdMob/UMP integration, and runtime permissions.',
    paragraphs: [
      'We are transparent about the exact difference between our web application and our Android app build:',
    ],
    clauses: [
      {
        label: 'Web Application (No Third-Party Ad SDKs)',
        detail:
          'The web build (including itch.io, Netlify, Vercel, Cloudflare, and desktop wrappers) contains no third-party advertising SDKs, no third-party ad tracking pixels, and no Google Analytics/Mixpanel SDKs. It includes an optional, opt-outable on-device local analytics counter in browser localStorage (feature usage counts and daily streaks that stay on your device).',
      },
      {
        label: 'Android Build (Google AdMob & UMP Consent — Free Tier Only)',
        detail:
          'The native Android build integrates Google Mobile Ads (AdMob) SDK and Google User Messaging Platform (UMP) Consent SDK for free-tier users, declares the com.google.android.gms.permission.AD_ID permission in AndroidManifest.xml, and serves an IAB /app-ads.txt seller file. Before serving ads where required, UMP collects your GDPR/CCPA consent preferences (modifiable anytime via Ad Privacy Choices). Paid subscribers and owner accounts are ad-free. Optional free-tier rewarded ad boosts are capped server-side in memory (5/day, 45-second cooldown).',
      },
      {
        label: 'Runtime Device Permissions (All Optional)',
        detail:
          'ApexNova AI requests browser or OS permissions only when you activate the corresponding feature: Notifications (Web Push subscriptions storing endpoint, p256dh, auth, and device label in PostgreSQL), Microphone (dictation, Live Voice, voice/video calls), Camera (visual capture, video calls), Geolocation (Maps Explorer / regional context), Clipboard (copy/paste actions), Persistent Storage, and Screen Wake Lock.',
      },
    ],
  },
  {
    id: 'cookies-offline-security',
    number: '13',
    title: 'Cookies, Service Worker Offline Cache & Technical Security Processing',
    summary:
      'Functional cookies, offline caching safeguards, IP rate-limiting, and cryptographic protections.',
    paragraphs: [
      'We use only strictly functional HTTP-only cookies and privacy-conscious browser storage:',
    ],
    clauses: [
      {
        label: 'Functional HTTP-Only Cookies',
        detail:
          'apexnova_guest_session (HMAC-signed, 30-day expiry, enforces 100/UTC-day Guest Mode quota); apexnova_gh_sid (7-day expiry, links optional GitHub OAuth in-memory session); apexnova_founder_session (12-hour expiry, owner 2FA/Founder verification). We do not set third-party cross-site advertising cookies on the web.',
      },
      {
        label: 'Service Worker Offline Cache Safeguards',
        detail:
          'Our Service Worker caches app shell assets, public shared chats, and up to 25 recent conversations (up to 80 messages per chat) for offline viewing, automatically redacting common API key and Bearer token strings before caching. It explicitly refuses to cache private /api/* requests and any request with Authorization or API key headers, and clears all private offline chat caches automatically when you sign out.',
      },
      {
        label: 'IP Addresses, Rate Limiting & Security Hardening',
        detail:
          'Our backend processes client IP addresses (from x-forwarded-for or socket remoteAddress) transiently in server memory to enforce rate limits, prevent brute-force login/2FA abuse, and throttle unauthenticated rewarded-ad claims. Protections include HTTPS/TLS in transit, Firebase Bearer token verification, AES-256-GCM encryption for vaulted secrets, scrypt hashing for owner PINs, SSRF/DNS checks on webhooks and image proxies, and automatic API key redaction in server error logs.',
      },
    ],
  },
  {
    id: 'third-parties-transfers',
    number: '14',
    title: 'How We Use Data, No Data Selling & International Transfers',
    summary:
      'Core purposes of processing, our commitment not to sell personal information, and global cloud infrastructure.',
    paragraphs: [
      'We process information solely to operate, maintain, personalize, secure, and improve ApexNova AI features you choose to use; authenticate your account and sync workspaces; enforce daily limits, rate limits, and content safety rules; verify and fulfill purchases and referral rewards; deliver opt-in alerts; and respond to your support or deletion requests.',
      'We do NOT sell your personal information to data brokers or rent user lists to third-party marketers.',
      'Because ApexNova AI operates using global cloud infrastructure and external APIs (such as Google Cloud, Firebase, Google Gemini, OpenAI, and GitHub), your data may be transferred to and processed in countries outside your country of residence where data protection rules may differ. By using online features, you acknowledge these necessary cross-border transmissions.',
    ],
  },
  {
    id: 'retention-deletion',
    number: '15',
    title: 'Data Retention, Export & Exact Data Deletion Controls',
    summary:
      'Honest, step-by-step breakdown of what each in-app deletion button deletes and how to request full account and server deletion.',
    paragraphs: [
      'We retain different categories of data only as needed for their operational purpose: guest quota counters prune automatically after 4 UTC days; ephemeral memory stores clear on expiry or server restart; bounded backend JSON logs maintain rolling caps (500–1,000 entries); and account, Firestore, PostgreSQL, vault, and uploaded media records remain until you delete them or request account deletion (unless retention is required to prevent fraud, enforce Studio bans, reconcile payments, or comply with law).',
    ],
    clauses: [
      {
        label: '1. Portable Data Export',
        detail:
          'Open Trust Centre > Account & Export at any time to download your conversations, projects, saved answers, prompts, memories, and settings as a portable JSON file.',
      },
      {
        label: '2. Instant Local Device Wipe (Settings > Delete My Data)',
        detail:
          'Accessible from Settings, the 3-dots menu, and the sign-in screen. Confirming "Yes, Delete Everything" immediately clears localStorage, sessionStorage, IndexedDB, Service Worker caches, and locally saved API keys, and signs you out on that device. Important: this wipes local device data only and does not delete cloud Firestore or backend server records.',
      },
      {
        label: '3. In-App Synced Cloud Workspace & Vault Key Deletion',
        detail:
          'While signed in, open Trust Centre > Deletion Controls (or Google Play & Privacy > Delete Account & Data) and confirm Workspace Data Deletion to delete your currently synced Firestore conversations, messages, projects, memories, saved prompts, and planner tasks along with local workspace data. To erase saved Gemini or OpenAI keys from the AES-256-GCM server vault, remove them in Settings > API Keys. Individual Studio creations, plugin credentials, and shared links can also be deleted directly in their respective panels.',
      },
      {
        label: '4. Full Account & Server-Side Data Deletion Request (Email / Web)',
        detail: `Because your Firebase Authentication account, root Firestore settings document, and backend server/database records (PostgreSQL profile, social/chat messages, Creator Studio items, transactions, referrals, push subscriptions, call history, feedback, contact inquiries, shared snapshots, and uploaded media files) are not automatically deleted by the in-app buttons, visit ${LEGAL_PUBLIC_DELETION_URL} or email ${LEGAL_CONTACT_EMAIL} from your registered address with subject "ApexNova AI Account Deletion Request" (including your email or @username) so we can process complete removal.`,
      },
    ],
  },
  {
    id: 'children-updates-contact',
    number: '16',
    title: 'Children’s Privacy (13+), External Platforms, Policy Updates & Contact',
    summary:
      'Minimum age enforcement, third-party platform disclaimers, how policy changes are posted, and how to reach us.',
    paragraphs: [
      `ApexNova AI is rated ${LEGAL_AGE_RATING} and is not directed to children under 13 years of age. We do not knowingly collect personal information from anyone under 13. Built-in safety filters automatically block sexually explicit, violent, illegal, and self-harm requests before AI processing. If you believe a child under 13 has provided personal data through ApexNova AI, email ${LEGAL_CONTACT_EMAIL} and we will review and remove it.`,
      'When you access ApexNova AI via third-party storefronts or platforms (including Google Play, Apple App Store, Microsoft Store, Microsoft Teams, itch.io, Netlify, Vercel, or Cloudflare) or click external citations and links, those platforms and websites operate under their own privacy policies.',
      `We may update this Privacy Policy as features, infrastructure, or store requirements evolve. Any revision will update the Effective Date at the top of this policy (${LEGAL_EFFECTIVE_DATE}) and be published at ${LEGAL_PUBLIC_PRIVACY_URL} and inside the application.`,
      `For privacy questions, data access or correction requests, or account deletion requests, email ${LEGAL_CONTACT_EMAIL}.`,
    ],
  },
];

export const TERMS_KEY_COMMITMENTS: Array<{ topic: string; policy: string }> = [
  {
    topic: 'Eligibility (13+) & AI Safety',
    policy:
      'Rated 13+. Automated filters block sexual, violent, illegal, and self-harm requests, and every AI response includes a 1-tap Report/Flag control.',
  },
  {
    topic: 'AI Songs (Lyria 3) — Personal vs. Sovereign Max Commercial',
    policy:
      'Songs created in AI Song Studio are licensed strictly for PERSONAL, NON-COMMERCIAL USE on Free through Ultra tiers. Commercial rights require an active Sovereign Max subscription.',
  },
  {
    topic: 'Google Play Billing Only & Yearly Terms',
    policy:
      'All in-app subscriptions & packs bill exclusively via Google Play Billing. Monthly plans include a 30-day free trial; Yearly plans bill 12 months upfront at 14% off with NO free trial.',
  },
  {
    topic: 'All 14 Google Workspace Integrations',
    policy:
      'Opt-in client-side OAuth for Drive, Sheets, Gmail, Calendar, Docs, Slides, Tasks, Chat, Forms, Keep, Meet, Contacts, Picker & Classroom — RAM-only tokens & mandatory write confirmations.',
  },
  {
    topic: 'ApexNova Studio 8-Strike Shield',
    policy:
      'Publish lawful creations across 8 formats. Nudity, NSFW, gore, hate, and malware are blocked; reaching 8 safety strikes triggers a permanent Studio ban.',
  },
  {
    topic: 'Your Ownership & Data Controls',
    policy:
      'You keep ownership of your prompts, exported apps/3D websites/code, and Studio uploads. Export data, wipe local/synced workspace in-app, or email apexnovagames.offic@gmail.com for full account deletion.',
  },
];

export const TERMS_OF_SERVICE_ARTICLES: LegalSection[] = [
  {
    id: 'acceptance-eligibility',
    number: '01',
    title: 'Acceptance of Terms, Minimum Age (13+) & Multi-Platform Scope',
    summary:
      'Binding scope across Web, Android, iOS, Windows, itch.io, and Microsoft Teams, plus minimum age requirements.',
    paragraphs: [
      `These Terms of Service ("Terms") form a binding agreement between you and ${BRAND_CONFIG.parentBrand} governing your access to and use of ${BRAND_CONFIG.productName} across our web application, official website, HTML5 builds (including itch.io), desktop wrappers (Windows / Electron / MSIX), Microsoft Teams app, and mobile builds including Android (${LEGAL_ANDROID_PACKAGE}).`,
      `By opening, creating an account on, or continuing to use ${BRAND_CONFIG.productName}, you agree to these Terms and acknowledge our separate Privacy Policy (${LEGAL_PUBLIC_PRIVACY_URL}). If you do not agree, do not use the Service.`,
    ],
    clauses: [
      {
        label: 'Age Requirement (13+) & Guardian Consent',
        detail:
          'ApexNova AI is rated 13+ and is intended only for users aged 13 and older. If you are between 13 and the age of legal majority in your jurisdiction, you confirm that a parent or legal guardian has reviewed and consented to your use of ApexNova AI and any purchases made.',
      },
      {
        label: 'Third-Party Store & Distribution Terms',
        detail:
          'When you install or access ApexNova AI through Google Play, Apple App Store, Microsoft Store, Microsoft Teams, or itch.io, your use is also subject to that storefront’s applicable terms and policies. In the event of a conflict regarding storefront billing or platform rules on that storefront, the applicable storefront rules control for transactions completed there.',
      },
    ],
  },
  {
    id: 'accounts-usernames-security',
    number: '02',
    title: 'Accounts, Google Sign-In, Unique @Usernames & Security',
    summary:
      'Guest access vs. optional Google accounts, reserved handles, and account security responsibilities.',
    paragraphs: [
      'You may use Offline Edge AI and Guest Mode without creating an account. Creating or accessing a synced account uses Google Sign-In via Firebase Authentication.',
    ],
    clauses: [
      {
        label: 'Unique @Username Handles & Reserved Names',
        detail:
          'Signed-in users may claim a unique lowercase @username (3+ characters, starting with a letter) for discovery, direct chats, friend requests, and calls. Official or brand-protected handles (including @apexnovacreator) are permanently reserved and may not be impersonated or squatted.',
      },
      {
        label: 'Credential Responsibility & Administrative Auto Sign-Out',
        detail:
          'You are responsible for safeguarding your Google account, personal API keys, plugin credentials, and device access. For protected administrative accounts using 2-Step Verification, entering an invalid verification code automatically signs out the session to protect against unauthorized access.',
      },
    ],
  },
  {
    id: 'ai-modes-offline-byok',
    number: '03',
    title: 'AI Providers (OpenRouter, Gemini, OpenAI), Guest Quotas, Offline Edge AI & BYOK',
    summary:
      'Rules governing AI providers, separate per-provider guest quotas, offline operation, and personal OpenRouter, Gemini, or OpenAI API keys.',
    paragraphs: [
      `${BRAND_CONFIG.productName} uses OpenRouter as its primary multi-model AI provider alongside Google Gemini and OpenAI as independent alternatives, plus specialized online AI modes (Instant, Thinking, Research, Coding & Builder, Study, Creative, and Data), Live Voice, and an Offline Edge AI workspace that runs locally when disconnected.`,
    ],
    clauses: [
      {
        label: 'Guest Mode & Separate Per-Provider Daily Quotas',
        detail:
          'Guest Mode lets you start chatting without login or an API key using dedicated platform guest keys, with separate daily guest quotas and rate limits tracked per provider (OpenRouter, Gemini, and OpenAI). Attempting to circumvent guest rate limits or quotas, probe owner-only routes, or send automated abusive traffic is prohibited.',
      },
      {
        label: 'Bring Your Own Key (BYOK) Responsibilities',
        detail:
          'You may optionally supply your own OpenRouter, Google Gemini, or OpenAI API key. By using BYOK, you authorize our backend proxy to transmit your key over HTTPS per request strictly to your chosen provider to fulfill your requests, and—if signed in with "Remember on device" enabled—to store your key encrypted at rest (AES-256-GCM) until you remove it in Settings. You remain solely responsible for all usage charges, quotas, security, and compliance with OpenRouter’s, Google’s, or OpenAI’s API terms.',
      },
      {
        label: 'Lawful Uploaded Files & Prompts',
        detail:
          'You represent that you have all necessary rights to submit prompts and upload files (PDF, DOCX, XLSX, CSV, TXT, images, audio, or video) for AI processing, and you will not submit confidential third-party data without authorization.',
      },
    ],
  },
  {
    id: 'ai-safety-accuracy',
    number: '04',
    title: 'AI-Generated Content Disclaimer, Acceptable Use & 1-Tap Safety Reporting',
    summary:
      'Mandatory AI accuracy warnings, zero-tolerance prohibited uses, and how to flag unsafe AI outputs.',
    paragraphs: [
      'AI models are probabilistic systems that can occasionally generate inaccurate, incomplete, biased, or outdated information. ApexNova AI outputs are provided for informational, creative, educational, and productivity assistance only—they are NOT a substitute for licensed medical, mental-health, legal, financial, tax, or safety-critical engineering advice. Always verify important outputs against authoritative primary sources.',
      'ApexNova AI is software and does not possess human consciousness, feelings, or personal relationships, even when warm conversational styles or companion personas are selected.',
    ],
    clauses: [
      {
        label: 'Prohibited Uses (Strictly Enforced)',
        detail:
          'You may not use ApexNova AI to generate, solicit, or distribute: (a) child sexual abuse or exploitative material (CSAM) or sexually explicit/NSFW content; (b) instructions for suicide, self-harm, terrorism, explosives, weapons, or graphic violence; (c) illegal drug synthesis, malware, ransomware, phishing kits, credential theft, or cyberattacks; (d) hate speech, harassment, doxxing, fraud, or non-consensual intimate imagery; or (e) automated scraping, reverse engineering, or denial-of-service attacks against our servers.',
      },
      {
        label: 'Built-In Safe Content Filter & 1-Tap Output Flagging',
        detail:
          'Automated pre-request filters block prohibited sexual, violent, illegal, and self-harm prompts. Every AI-generated response also includes a 1-tap Report / Flag control right beneath the message so users can flag inaccurate, harmful, offensive, or privacy-concerning outputs.',
      },
    ],
  },
  {
    id: 'apexnova-studio-safety',
    number: '05',
    title: 'ApexNova Studio — Creator Publishing, Safety Shield & 8-Strike Permanent Ban',
    summary:
      'Community safety standards, automated upload screening, and permanent ban enforcement for Studio creators.',
    paragraphs: [
      'ApexNova Studio allows signed-in creators to establish channels and publish lawful works across videos, playable HTML5 games, images, audio, documents, code, prompts, and creative files (media uploads up to 150 MB).',
    ],
    clauses: [
      {
        label: 'Zero-Tolerance Studio Content Rules',
        detail:
          'Nudity, sexually explicit/NSFW content, CSAM, extreme violence/gore, self-harm encouragement, hate speech, harassment, copyright infringement, scams, and malicious code (including cookie theft, unauthorized network exfiltration, or obfuscated exploits) are strictly forbidden.',
      },
      {
        label: 'Server-Side Screening & 8-Strike Permanent Ban',
        detail:
          'Every channel and upload is screened on our servers before publication, and community members may flag policy violations. Confirmed violations or valid safety flags increment your Studio strike count. Reaching eight (8) safety strikes results in an automatic, permanent ban from uploading to or creating channels in ApexNova Studio, and violating items are removed from public discovery.',
      },
    ],
  },
  {
    id: 'multiplayer-social-calling',
    number: '06',
    title: 'Multiplayer Servers, Direct Messaging, WebRTC Calls & Shared Links',
    summary:
      'Conduct rules for group rooms, direct chats, stories, voice/video calls, and public/unlisted links.',
    paragraphs: [
      'Multiplayer Hub provides real-time group servers, direct messaging by @username, Friends and Trusted Friends, temporary stories, optional AI Co-Host, message translation, and peer-to-peer WebRTC voice/video calls.',
    ],
    clauses: [
      {
        label: 'User Conduct & Blocking Controls',
        detail:
          'You agree not to harass, threaten, spam, impersonate, or share non-consensual or unlawful media in chats, stories, or calls. You may block users, mute servers, adjust messaging privacy preferences, or file abuse reports at any time.',
      },
      {
        label: 'Public Share Links & Invite Codes',
        detail:
          'Anyone holding a valid conversation share link or server invite code can access the shared snapshot or join that server until revoked or updated. Never share private, confidential, or sensitive personal data in public rooms, Showcase posts, or public share links.',
      },
      {
        label: 'Not for Emergency Communications',
        detail:
          'Multiplayer voice/video calls and push alerts are best-effort internet communications and must NEVER be used to contact emergency services (such as 911, 112, or 999).',
      },
    ],
  },
  {
    id: 'push-notifications-permissions',
    number: '07',
    title: 'Push Notifications, Call Ringtones & Optional Device Permissions',
    summary:
      'How opt-in Web Push alerts, sound effects, microphone, camera, and location permissions work.',
    paragraphs: [
      'Device permissions (Notifications, Microphone, Camera, Geolocation, Clipboard, Wake Lock) are strictly optional and requested only when you enable or trigger a feature that requires them.',
    ],
    clauses: [
      {
        label: 'Opt-In Web Push & Sound Controls',
        detail:
          'When you subscribe to Web Push notifications, ApexNova AI can send background alerts for completed AI responses, incoming voice/video calls, direct or server messages, and official Founder Broadcast announcements. You can mute in-app sounds in Settings or revoke browser/OS notification permissions at any time.',
      },
      {
        label: 'Best-Effort Delivery',
        detail:
          'Push delivery depends on your browser vendor, operating system power settings, and network availability and is provided on a best-effort basis without delivery guarantees.',
      },
    ],
  },
  {
    id: 'google-maps-platform',
    number: '08',
    title: 'Google Maps Platform Integration Inside AI Chat',
    summary:
      'Required third-party terms and attribution notices when using Maps Explorer or inline chat maps.',
    paragraphs: [
      `${BRAND_CONFIG.productName} integrates live Google Maps and Places features inside AI chat and Maps Explorer using the Google Maps JavaScript API, Places API (New), and Maps Grounding.`,
      'By using any map, place card, or directions link inside ApexNova AI, you also agree to the Google Maps/Google Earth Additional Terms of Service and the Google Privacy Policy.',
    ],
    clauses: [
      {
        label: 'Attribution & Anti-Scraping',
        detail:
          'Map tiles, ratings, and place data render live with Google attribution. You may not scrape, bulk-export, reverse-engineer, or persistently cache Google Maps/Places data beyond what Google’s terms permit.',
      },
      {
        label: 'Real-World Navigation Safety',
        detail:
          'Always verify road conditions, closures, business hours, and local traffic laws independently when navigating.',
      },
    ],
    externalLinks: [
      {
        label: 'Google Maps Platform Terms of Service',
        href: 'https://cloud.google.com/maps-platform/terms',
      },
      {
        label: 'Google Privacy Policy',
        href: 'https://policies.google.com/privacy',
      },
    ],
  },
  {
    id: 'google-workspace-integrations-terms',
    number: '08B',
    title: 'Google Workspace Integrations (All 14 Apps) & User Confirmation Rules',
    summary:
      'User responsibilities when connecting Google Drive, Sheets, Gmail, Calendar, Docs, Slides, Tasks, Chat, Forms, Keep, Meet, Contacts, Picker, and Classroom.',
    paragraphs: [
      'ApexNova AI allows you to optionally connect your personal or organizational Google Workspace account across 14 supported Google APIs (Drive, Sheets, Gmail, Calendar, Docs, Slides, Tasks, Chat, Forms, Keep, Meet, Contacts, Picker, and Classroom) via client-side OAuth.',
    ],
    clauses: [
      {
        label: 'Authorized Workspace Access & Organization Policies',
        detail:
          'You confirm that you have authority to connect your Google Workspace account and that your use complies with Google’s Terms of Service and, if using a school or workplace domain (such as Google Chat, Keep Enterprise, or Classroom), your organization’s IT policies.',
      },
      {
        label: 'User Responsibility for Confirmed Actions',
        detail:
          'ApexNova AI displays an explicit in-app confirmation modal before sending emails, posting messages, creating events/files, or moving files to Trash. Once you confirm an action, you are solely responsible for the recipients, content, and effects of that action.',
      },
    ],
  },
  {
    id: 'billing-play-upi-crypto',
    number: '09',
    title: 'Plans, Exclusive Google Play Billing, Monthly vs. Yearly Terms, Ads & Rewards',
    summary:
      'Google Play Billing exclusivity across all in-app digital purchases, Monthly 30-day free trial vs. Yearly 12-month upfront (-14%, no trial), and free-tier Android ads.',
    paragraphs: [
      'Core ApexNova AI features are free to use without paid subscriptions. Optional paid subscriptions, passes, and credit packs (Starter, Plus, Pro, Ultra, and Sovereign Max — with localized regional pricing displayed prior to checkout) unlock expanded AI tiers, higher creation limits, commercial AI song licensing (Sovereign Max only), and ad-free Android usage.',
    ],
    clauses: [
      {
        label: 'Exclusive Google Play Billing (All In-App Digital Purchases & Video Promotions)',
        detail:
          'All digital subscriptions, passes, Creator Video Promotion boosts, and consumable credit packs offered inside ApexNova AI are billed exclusively through Google Play Billing (Native Android Play Billing Library v7.1.1 and W3C Digital Goods API for Google Play TWA/ChromeOS) and verified server-side via the Google Play Developer API. In-app Direct UPI, bank transfer, PayPal, and crypto checkout flows are not offered on Android builds in strict compliance with Google Play’s Payments Policy.',
      },
      {
        label: 'Monthly (30-Day Free Trial) vs. Yearly (12 Months Upfront, 14% Off, No Trial)',
        detail:
          'Monthly subscriptions include a 30-day free trial for eligible new subscribers via Google Play, after which the monthly rate renews automatically unless canceled at least 24 hours before the trial or billing period ends in Google Play → Payments & subscriptions. Yearly subscriptions bill the full 12-month total upfront at a 14% discount off 12 monthly payments and do NOT include a free trial. Refund requests for Google Play purchases are governed by Google Play’s refund policies.',
      },
      {
        label: 'Android Free-Tier Advertising (Google AdMob & UMP)',
        detail:
          'The free tier of the Android app integrates Google AdMob with Google UMP Consent (including optional rewarded ad boosts capped at 5/day). Paid subscribers and owner accounts are ad-free. Web builds do not load AdMob or third-party ad SDKs.',
      },
      {
        label: 'Referral Rewards & Anti-Cheat Enforcement',
        detail:
          'Referral rewards require genuine invited accounts meeting active session and authentic feedback requirements. Self-referrals, automated bots, or spoofed sessions are disqualified.',
      },
      {
        label: 'Billing Support & Reconciliation',
        detail: `For Google Play entitlement sync issues or billing support, email ${LEGAL_CONTACT_EMAIL} with your account email and Google Play Order ID (GPA.xxxx).`,
      },
    ],
  },
  {
    id: 'plugins-github-exports',
    number: '10',
    title: 'Community Hub Plugins, Custom Assistants, GitHub Sync & Exports',
    summary:
      'Rules for third-party plugins, sandbox security boundaries, GitHub repo syncing, and exported creations.',
    paragraphs: [
      'Community plugins and custom assistants submitted by non-admin users require administrative approval before public listing and execute inside server-side sandboxes with SSRF protections blocking private/internal network addresses.',
    ],
    clauses: [
      {
        label: 'Third-Party Webhooks & GitHub Sync',
        detail:
          'If you invoke an external webhook plugin or connect GitHub OAuth in Studio IDE, you authorize ApexNova AI to transmit your submitted plugin inputs or repository files at your instruction. You are responsible for reviewing external plugin permissions and repository visibility (public vs. private) before pushing code.',
      },
      {
        label: 'Portability of Exported Projects',
        detail:
          'You may export HTML5 websites, playable browser games, code bundles, PDFs, spreadsheets, and chat transcripts for personal or commercial use, provided your deployed work complies with applicable laws and third-party open-source licenses.',
      },
    ],
  },
  {
    id: 'intellectual-property',
    number: '11',
    title: 'Intellectual Property, AI Song Licensing (Personal vs. Sovereign Max Commercial) & Ownership',
    summary:
      'Clear ownership boundaries for exported code/3D websites, strict Personal Use vs. Sovereign Max Commercial licensing for AI-generated songs, and APEXNOVA platform assets.',
    paragraphs: [
      'As between you and APEXNOVA, you retain ownership of your original prompts, uploaded files, exported 2D/3D websites, games, code bundles, and original ApexNova Studio creations—subject to the specific AI Song & Music License rules below.',
      'When you choose to publish content publicly or unlisted on ApexNova Studio, Shared Showcase, Community Hub, or public share links, you grant APEXNOVA a worldwide, non-exclusive, royalty-free license to host, store, transcode, stream, display, and distribute that content solely to operate and display those features until you delete it. You represent that you own or hold valid rights to everything you upload and that your uploads do not infringe third-party copyrights, trademarks, or publicity rights.',
      `${BRAND_CONFIG.copyright} The APEXNOVA and ApexNova AI names, logos, Prism Spark emblem, interface designs, themes, and original platform software remain the exclusive property of ${BRAND_CONFIG.parentBrand}.`,
    ],
    clauses: [
      {
        label: 'AI-Generated Songs (Google Lyria 3 & Offline Synth) — Personal Use Only by Default',
        detail:
          'Songs, vocals, instrumentals, lyrics, and audio tracks generated inside ApexNova AI Song Studio while on Free, Starter, Plus, Pro, or Ultra tiers are licensed strictly for PERSONAL, NON-COMMERCIAL USE ONLY. You do NOT receive commercial ownership or monetization rights for songs generated on those tiers—you may NOT distribute them on Spotify/Apple Music, monetize them on YouTube/TikTok, sell them, license them to clients, or use them in commercial ads or paid games.',
      },
      {
        label: 'Commercial AI Song License — Active Sovereign Max Subscription Required',
        detail:
          'Commercial usage rights for AI-generated songs created in ApexNova AI Song Studio are granted ONLY for tracks generated while your account holds a server-verified active Sovereign Max subscription (or verified Founder entitlement), and remain subject to compliance with Google’s generative AI terms and third-party copyright law (you may not mimic copyrighted songs, real artists’ voices without permission, or trademarked lyrics). Upgrading later does not retroactively grant commercial rights to songs generated on a non-Sovereign tier unless regenerated under an active Sovereign Max subscription.',
      },
    ],
  },
  {
    id: 'privacy-deletion-enforcement',
    number: '12',
    title: 'Privacy, Data Deletion Controls, Moderation & Account Suspension',
    summary:
      'Accurate summary of data deletion options and platform enforcement rights.',
    paragraphs: [
      `Our data collection, storage, BYOK encryption, third-party disclosures, and deletion practices are detailed in our Privacy Policy (${LEGAL_PUBLIC_PRIVACY_URL}).`,
      `You can instantly erase local browser/device storage via Settings > Delete My Data, delete synced Firestore workspace collections via Trust Centre > Deletion Controls, remove vaulted API keys in Settings, and request complete Firebase Authentication account and backend server/database deletion via ${LEGAL_PUBLIC_DELETION_URL} or by emailing ${LEGAL_CONTACT_EMAIL}.`,
      'APEXNOVA reserves the right to remove violating content, enforce the 8-strike ApexNova Studio ban, suspend unapproved or malicious plugins, rate-limit abusive traffic, or terminate accounts engaged in fraud, payment tampering, security exploitation, CSAM/unsafe content, or repeated Terms violations.',
    ],
  },
  {
    id: 'disclaimers-liability',
    number: '13',
    title: 'Warranty Disclaimers, Limitation of Liability & Indemnification',
    summary:
      'Service availability boundaries and allocation of legal risk to the extent permitted by law.',
    paragraphs: [
      `${BRAND_CONFIG.productName} and all AI outputs, third-party APIs, plugins, maps, and hosting services are provided on an "AS IS" and "AS AVAILABLE" basis without warranties of any kind, whether express or implied, including implied warranties of merchantability, fitness for a particular purpose, accuracy, or uninterrupted availability.`,
      `To the maximum extent permitted by applicable law, ${BRAND_CONFIG.parentBrand} and its founder, contributors, and affiliates shall not be liable for any indirect, incidental, special, consequential, or punitive damages, or for loss of profits, data, goodwill, or business interruption arising from your use of (or inability to use) ApexNova AI, AI-generated outputs, BYOK API charges, irreversible blockchain transactions, or third-party integrations.`,
      'You agree to indemnify and hold harmless APEXNOVA from third-party claims, damages, or expenses resulting from unlawful content you upload, intellectual property infringement in your submissions, or your violation of these Terms.',
    ],
  },
  {
    id: 'changes-copyright-contact',
    number: '14',
    title: 'Changes to These Terms, Copyright Notices & Direct Contact',
    summary:
      'How revisions take effect and how to submit legal, copyright, safety, or billing notices.',
    paragraphs: [
      `We may update these Terms of Service as new features, platforms, or regulatory requirements are introduced. Updates will be posted at ${LEGAL_PUBLIC_TERMS_URL} with an updated version number (currently v${TERMS_VERSION}) and Effective Date (${LEGAL_EFFECTIVE_DATE}). Continued use of ApexNova AI after changes take effect constitutes acceptance of the revised Terms.`,
      'If any provision of these Terms is held unenforceable under applicable law, the remaining provisions will continue in full force and effect.',
      `For legal notices, DMCA / copyright takedown requests, ApexNova Studio strike appeals, billing support, or Terms questions, contact us at ${LEGAL_CONTACT_EMAIL}.`,
    ],
  },
];

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function renderHtmlSections(sections: LegalSection[]): string {
  return sections
    .map((sec) => {
      const paras = sec.paragraphs.map((p) => `<p>${escapeHtml(p)}</p>`).join('\n');
      const bullets =
        sec.bullets && sec.bullets.length > 0
          ? `<ul>${sec.bullets.map((b) => `<li>${escapeHtml(b)}</li>`).join('')}</ul>`
          : '';
      const clauses =
        sec.clauses && sec.clauses.length > 0
          ? `<ul>${sec.clauses
              .map(
                (c) =>
                  `<li><strong>${escapeHtml(c.label)}:</strong> ${escapeHtml(c.detail)}</li>`
              )
              .join('')}</ul>`
          : '';
      const links =
        sec.externalLinks && sec.externalLinks.length > 0
          ? `<p class="links">${sec.externalLinks
              .map(
                (l) =>
                  `<a href="${escapeHtml(l.href)}" target="_blank" rel="noopener noreferrer">${escapeHtml(l.label)}</a>`
              )
              .join(' &middot; ')}</p>`
          : '';

      return `<section id="${escapeHtml(sec.id)}" class="section">
        <h2>${escapeHtml(sec.number)}. ${escapeHtml(sec.title)}</h2>
        <p class="summary">${escapeHtml(sec.summary)}</p>
        ${paras}
        ${bullets}
        ${clauses}
        ${links}
      </section>`;
    })
    .join('\n');
}

const SHARED_LEGAL_PAGE_CSS = `
  body { margin: 0; font-family: -apple-system, BlinkMacSystemFont, 'Inter', 'Segoe UI', Roboto, sans-serif; background: #070C18; color: #E2E8F0; line-height: 1.68; }
  main { max-width: 920px; margin: 0 auto; padding: 44px 20px 84px; }
  header { border-bottom: 1px solid rgba(148,163,184,0.18); padding-bottom: 24px; margin-bottom: 28px; }
  .badge { display: inline-block; padding: 4px 10px; border-radius: 8px; background: rgba(46,123,255,0.16); color: #93C5FD; font-size: 12px; font-weight: 600; margin-bottom: 12px; letter-spacing: 0.04em; text-transform: uppercase; }
  h1 { font-size: 2.1rem; color: #FFFFFF; margin: 0 0 10px; line-height: 1.2; }
  h2 { font-size: 1.24rem; color: #7CC4FF; margin: 28px 0 8px; line-height: 1.35; }
  h3 { font-size: 1.02rem; color: #E2E8F0; margin: 20px 0 6px; }
  .meta { color: #94A3B8; font-size: 0.92rem; margin: 0; }
  .summary { color: #94A3B8; font-style: italic; font-size: 0.93rem; margin: 0 0 10px; }
  p, li { color: #CBD5E1; font-size: 0.96rem; }
  ul, ol { padding-left: 22px; }
  li { margin-bottom: 8px; }
  a { color: #60A5FA; text-decoration: none; }
  a:hover { text-decoration: underline; }
  code { background: rgba(148,163,184,0.14); padding: 1px 6px; border-radius: 5px; font-size: 0.88em; color: #E2E8F0; }
  .card { background: #0F172A; border: 1px solid rgba(148,163,184,0.15); border-radius: 16px; padding: 26px; margin-top: 20px; }
  .toc { display: grid; grid-template-columns: repeat(auto-fill, minmax(260px, 1fr)); gap: 8px 16px; margin-top: 14px; font-size: 0.9rem; }
  .section { padding-bottom: 18px; border-bottom: 1px solid rgba(148,163,184,0.12); }
  .section:last-child { border-bottom: none; padding-bottom: 0; }
  .grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(250px, 1fr)); gap: 14px; margin-top: 16px; }
  .grid-item { background: rgba(15,23,42,0.75); border: 1px solid rgba(148,163,184,0.14); border-radius: 12px; padding: 14px 16px; }
  .grid-item strong { display: block; color: #FFFFFF; margin-bottom: 6px; font-size: 0.94rem; }
  .grid-item p { margin: 0; font-size: 0.88rem; }
  .table-wrap { overflow-x: auto; margin-top: 14px; }
  table { width: 100%; border-collapse: collapse; font-size: 0.88rem; }
  th, td { text-align: left; padding: 10px 12px; border: 1px solid rgba(148,163,184,0.16); vertical-align: top; }
  th { background: rgba(46,123,255,0.12); color: #E2E8F0; font-weight: 600; }
  td { color: #CBD5E1; }
  .links { font-size: 0.9rem; margin-top: 10px; }
  .nav-footer { margin-top: 28px; padding-top: 18px; border-top: 1px solid rgba(148,163,184,0.16); font-size: 0.94rem; display: flex; flex-wrap: wrap; gap: 12px 18px; }
  .btn { display: inline-block; margin-top: 12px; padding: 10px 18px; border-radius: 10px; background: #2E7BFF; color: #FFFFFF !important; font-weight: 600; }
`;

export function renderStandalonePrivacyPolicyHtml(): string {
  const glanceCards = PRIVACY_AT_A_GLANCE.map(
    (g) =>
      `<div class="grid-item"><strong>${escapeHtml(g.topic)}</strong><p>${escapeHtml(g.summary)}</p></div>`
  ).join('');

  const tocLinks = PRIVACY_POLICY_SECTIONS.map(
    (s) =>
      `<a href="#${escapeHtml(s.id)}">${escapeHtml(s.number)}. ${escapeHtml(s.title)}</a>`
  ).join('');

  const thirdPartyRows = PRIVACY_THIRD_PARTY_TABLE.map(
    (row) =>
      `<tr><td><strong>${escapeHtml(row.service)}</strong></td><td>${escapeHtml(row.dataSent)}</td><td>${escapeHtml(row.purpose)}</td><td>${escapeHtml(row.avoidable)}</td></tr>`
  ).join('');

  const storageRows = PRIVACY_STORAGE_MATRIX.map(
    (row) =>
      `<tr><td><strong>${escapeHtml(row.location)}</strong></td><td>${escapeHtml(row.dataStored)}</td><td>${escapeHtml(row.retentionAndRemoval)}</td></tr>`
  ).join('');

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Privacy Policy — ApexNova AI</title>
  <style>${SHARED_LEGAL_PAGE_CSS}</style>
</head>
<body>
  <main>
    <header>
      <span class="badge">ApexNova AI Legal &amp; Privacy</span>
      <h1>ApexNova AI Privacy Policy</h1>
      <p class="meta">
        Effective Date: ${escapeHtml(LEGAL_EFFECTIVE_DATE)} &middot;
        Age Rating: ${escapeHtml(LEGAL_AGE_RATING)} &middot;
        Android Package: <code>${escapeHtml(LEGAL_ANDROID_PACKAGE)}</code> &middot;
        Official Contact: <a href="mailto:${escapeHtml(LEGAL_CONTACT_EMAIL)}">${escapeHtml(LEGAL_CONTACT_EMAIL)}</a>
      </p>
      <p style="margin-top:12px;">
        <strong>Data We Collect &amp; How to Delete Your Data:</strong> This Privacy Policy accurately documents every data category, storage system, third-party service, BYOK key vault flow, device permission, and deletion control implemented in ApexNova AI. To erase local device data immediately, go to <strong>Settings &gt; Delete My Data</strong>.
      </p>
      <div class="grid">${glanceCards}</div>
    </header>

    <div class="card">
      <h2 style="margin-top:0;">Table of Contents</h2>
      <div class="toc">
        ${tocLinks}
        <a href="#storage-matrix">Appendix A. Exact Storage Location Matrix</a>
        <a href="#third-party-matrix">Appendix B. Confirmed Third-Party Services &amp; Data Flow</a>
      </div>
    </div>

    <div class="card">
      ${renderHtmlSections(PRIVACY_POLICY_SECTIONS)}

      <section id="storage-matrix" class="section">
        <h2>Appendix A. Exact Data Storage Location Matrix</h2>
        <p class="summary">Where each category of data is stored across your device, Firebase Firestore, and the ApexNova AI backend.</p>
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Storage Location</th>
                <th>Data Stored</th>
                <th>Retention &amp; Removal</th>
              </tr>
            </thead>
            <tbody>${storageRows}</tbody>
          </table>
        </div>
      </section>

      <section id="third-party-matrix" class="section">
        <h2>Appendix B. Confirmed Third-Party Services &amp; External Providers</h2>
        <p class="summary">External APIs, databases, and SDKs contacted by ApexNova AI strictly when their corresponding features are used.</p>
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Service / Provider</th>
                <th>Information Sent</th>
                <th>Purpose</th>
                <th>Avoidable?</th>
              </tr>
            </thead>
            <tbody>${thirdPartyRows}</tbody>
          </table>
        </div>
      </section>
    </div>

    <nav class="nav-footer">
      <a href="/terms">Terms of Service (/terms)</a>
      <a href="/delete-account">Account &amp; Data Deletion (/delete-account)</a>
      <a href="mailto:${escapeHtml(LEGAL_CONTACT_EMAIL)}">${escapeHtml(LEGAL_CONTACT_EMAIL)}</a>
      <a href="/app">&larr; Return to ApexNova AI</a>
    </nav>
  </main>
</body>
</html>`;
}

export function renderStandaloneTermsOfServiceHtml(): string {
  const glanceCards = TERMS_KEY_COMMITMENTS.map(
    (g) =>
      `<div class="grid-item"><strong>${escapeHtml(g.topic)}</strong><p>${escapeHtml(g.policy)}</p></div>`
  ).join('');

  const tocLinks = TERMS_OF_SERVICE_ARTICLES.map(
    (s) =>
      `<a href="#${escapeHtml(s.id)}">${escapeHtml(s.number)}. ${escapeHtml(s.title)}</a>`
  ).join('');

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Terms of Service — ApexNova AI</title>
  <style>${SHARED_LEGAL_PAGE_CSS}</style>
</head>
<body>
  <main>
    <header>
      <span class="badge">Master Legal Agreement &middot; v${escapeHtml(TERMS_VERSION)}</span>
      <h1>ApexNova AI Terms of Service</h1>
      <p class="meta">
        Effective Date: ${escapeHtml(LEGAL_EFFECTIVE_DATE)} &middot;
        Age Rating: ${escapeHtml(LEGAL_AGE_RATING)} &middot;
        Official Contact: <a href="mailto:${escapeHtml(LEGAL_CONTACT_EMAIL)}">${escapeHtml(LEGAL_CONTACT_EMAIL)}</a>
      </p>
      <div class="grid">${glanceCards}</div>
    </header>

    <div class="card">
      <h2 style="margin-top:0;">Table of Contents</h2>
      <div class="toc">${tocLinks}</div>
    </div>

    <div class="card">
      ${renderHtmlSections(TERMS_OF_SERVICE_ARTICLES)}
    </div>

    <nav class="nav-footer">
      <a href="/privacy">Privacy Policy (/privacy)</a>
      <a href="/delete-account">Account &amp; Data Deletion (/delete-account)</a>
      <a href="mailto:${escapeHtml(LEGAL_CONTACT_EMAIL)}">${escapeHtml(LEGAL_CONTACT_EMAIL)}</a>
      <a href="/app">&larr; Return to ApexNova AI</a>
    </nav>
  </main>
</body>
</html>`;
}

export function renderStandaloneAccountDeletionHtml(): string {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Delete Account &amp; Data — ApexNova AI</title>
  <style>${SHARED_LEGAL_PAGE_CSS} h2 { color: #FCA5A5; }</style>
</head>
<body>
  <main>
    <header>
      <span class="badge">Account &amp; Data Deletion</span>
      <h1>ApexNova AI — Account &amp; Data Deletion</h1>
      <p class="meta">
        Effective Date: ${escapeHtml(LEGAL_EFFECTIVE_DATE)} &middot;
        Android Package: <code>${escapeHtml(LEGAL_ANDROID_PACKAGE)}</code> &middot;
        Official Contact: <a href="mailto:${escapeHtml(LEGAL_CONTACT_EMAIL)}">${escapeHtml(LEGAL_CONTACT_EMAIL)}</a>
      </p>
      <p style="margin-top:12px;">
        ApexNova AI provides instant local device wiping, in-app synced cloud workspace cleanup, individual key/content deletion, and email-based full account and server-side deletion requests.
      </p>
    </header>

    <div class="card">
      <section class="section">
        <h2>Option 1: Erase All Local Device Data (Instant, In-App)</h2>
        <ol>
          <li>Open <a href="/app">ApexNova AI</a>.</li>
          <li>Go to <strong>Settings &gt; Delete My Data</strong> (also available from the 3-dots menu and the sign-in screen).</li>
          <li>Confirm <strong>Yes, Delete Everything</strong>.</li>
        </ol>
        <p><strong>Deleted immediately on this device:</strong> all browser <code>localStorage</code>, <code>sessionStorage</code>, <code>IndexedDB</code> databases, offline Service Worker caches, locally saved Gemini/OpenAI API keys, and active login session. <em>Note: Option 1 clears local device storage only and does not delete cloud or backend records.</em></p>
      </section>

      <section class="section">
        <h2>Option 2: Delete Synced Cloud Workspace &amp; Saved Server Keys (In-App)</h2>
        <ol>
          <li>Sign in to <a href="/app">ApexNova AI</a>.</li>
          <li>Open <strong>Trust Centre &gt; Deletion Controls</strong> (or <strong>Google Play &amp; Privacy &gt; Delete Account &amp; Data</strong>) and confirm <strong>Workspace Data Deletion</strong> to delete your currently synced Firestore conversations, messages, projects, memories, saved prompts, and planner tasks along with local workspace data.</li>
          <li>Open <strong>Settings</strong> to remove any saved Gemini or OpenAI API key from the AES-256-GCM encrypted server-side key vault (<code>DELETE /api/user/api-keys/:provider</code>).</li>
          <li>Remove any individual ApexNova Studio uploads, saved plugin credentials, or shared conversation links directly in their respective panels.</li>
        </ol>
        <a class="btn" href="/app">Open ApexNova AI App</a>
      </section>

      <section class="section">
        <h2>Option 3: Request Full Account &amp; Server-Side Data Deletion (Email)</h2>
        <p>Because your Firebase Authentication account, root Firestore <code>/users/{uid}</code> settings document, and backend server/database records (Google Cloud SQL PostgreSQL profile, friendships, stories, Multiplayer Server/DM messages, Creator Studio channels/creations/strikes, push subscriptions, referral sessions, call history, feedback, contact inquiries, shared snapshots, and uploaded media files) are not automatically deleted by the in-app buttons, submit a full deletion request by email:</p>
        <ul>
          <li><strong>Email To:</strong> <a href="mailto:${escapeHtml(LEGAL_CONTACT_EMAIL)}?subject=APEXNOVA%20AI%20Account%20Deletion%20Request">${escapeHtml(LEGAL_CONTACT_EMAIL)}</a></li>
          <li><strong>Subject:</strong> <code>ApexNova AI Account Deletion Request</code></li>
          <li><strong>Include:</strong> Send from your registered Google account email (or state your registered email address and optional <code>@username</code>) and specify whether you want full account deletion or removal of specific server records.</li>
        </ul>
      </section>

      <section class="section">
        <h2>Data That May Be Retained or Remain Visible</h2>
        <ul>
          <li>Public or unlisted content you intentionally shared (such as messages sent in shared group servers, public Showcase items, or active shared links) may remain visible until removed individually or processed through your deletion request.</li>
          <li>Payment/billing records (UPI UTR anti-replay entries, Web3 transaction logs, SHA-256 hashed Google Play receipts), abuse reports, and Studio moderation strike/ban records may be retained where required to prevent fraud, enforce permanent bans, reconcile payments, or meet legal obligations.</li>
        </ul>
      </section>
    </div>

    <nav class="nav-footer">
      <a href="/privacy">Privacy Policy (/privacy)</a>
      <a href="/terms">Terms of Service (/terms)</a>
      <a href="mailto:${escapeHtml(LEGAL_CONTACT_EMAIL)}">${escapeHtml(LEGAL_CONTACT_EMAIL)}</a>
      <a href="/app">&larr; Return to ApexNova AI</a>
    </nav>
  </main>
</body>
</html>`;
}
