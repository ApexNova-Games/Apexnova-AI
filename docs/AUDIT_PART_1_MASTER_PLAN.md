# ApexNova AI — Part 1 of 5: Complete Ecosystem Audit & Master Plan

**Tagline:** Intelligence Beyond Limits  
**Audit Date:** December 19, 2026  
**Scope:** Complete read-only inspection of source code, architecture, API routes, Cloud SQL & Firestore schemas, runtime environment status, live HTTP health, automated tests (`tests/apexnova.test.mjs`), security posture, and UI/UX interactions.  
**Policy:** Zero working features removed or altered in Part 1. All findings reflect verified inspection and test execution.

---

## 1. Executive Summary & Verified Baseline

ApexNova AI is a **large-scale, multi-product AI ecosystem** built on **React 19 + Vite 8 + TypeScript + Tailwind CSS v4** frontend, **Express + WebSocket (`server.ts`)** backend, **Cloud SQL PostgreSQL (Drizzle ORM)** primary relational ledger, **Firebase Auth & Cloud Firestore** (`firestore.rules`) for auth-scoped user data, **PWA (Workbox)** offline shell, and **Capacitor / Electron / Teams / itch.io** packaging configs.

| Metric | Verified Value |
|---|---|
| Total Frontend Components | `94` files in `src/components/` + `7` files in `src/components/tube/` (`93,324+` LOC total) |
| Entry Monolith Sizes | `src/App.tsx` (**9,754 LOC**), `server.ts` (**5,728 LOC**) |
| Client Lib Modules | `51` files in `src/lib/` + `2` data modules in `src/data/` |
| Backend Service Modules | `29` files in `server/` + `8` modular route files in `server/routes/` + `8` provider files + `2` service files |
| HTTP API Surface | **242** endpoints across `server.ts` and `server/routes/*.ts` |
| Cloud SQL Tables | **17** Drizzle PostgreSQL tables (`src/db/schema.ts`) |
| Firestore Security Rules | `717` lines, default-deny with strict schema checks & owner-admin allowlist |
| TypeScript (`tsc --noEmit`) | **PASS (0 errors)** |
| Production Build (`vite build`) | **PASS** |
| Automated Test Suite (`apexnova.test.mjs`) | **47 / 58 PASS, 11 FAIL** (9 missing release bundles + 2 restored data-file contract mismatches) |
| Dead Links / Empty Click Handlers | **0** `href="#"` and **0** `onClick={() => {}}` found in `src/components/` |
| Runtime Live Env Keys Set | **3 / 26** (`GEMINI_API_KEY`, `SQL_HOST`, `SQL_DB_NAME`) |

### Live HTTP Endpoint Smoke Check (Verified `127.0.0.1:3000`)
- `GET /api/health` → `200`
- `GET /api/creator/channels` → `200`
- `GET /api/publish/public` → `200`
- `GET /api/creator/rewards/catalog` → `200`
- `GET /api/gamepilot/catalog` → `200`
- `GET /api/assets/status` → `200`
- `GET /api/payments/owner-payout-config` (unauth) → `401`
- `PUT /api/payments/owner-payout-config` (unauth) → `401`
- `GET /api/release/apexnova-tube.zip` (unauth) → `401` (owner-only protected)

---

## 2. Ecosystem Architecture Overview

### Frontend Layer (`src/`)
- **Core App Shell:** `src/App.tsx` (routing for `/`, `/app`, `/tube/*`, `/p/*`, `/privacy`, `/terms`, `/delete-account`, `/s/*`), `Sidebar.tsx`, `WorkspaceWelcomeView.tsx`, `ChatComposer.tsx`, `MessageItem.tsx`, `HeaderOverflowMenu.tsx`, `CommandPaletteModal.tsx`.
- **Styling & Motion:** Tailwind CSS v4, ApexNova Cobalt Blue design system (`#2E7BFF`, `#1D64E8`, `#68A2FF`, `#38BDF8`), dark (`#050914`/`#090F1E`/`#0D152B`) and light (`#FFFFFF`/`#F1F5FB`/`#E2E8F0`) themes, `framer-motion` animations.
- **PWA & Offline:** `vite-plugin-pwa` (Workbox `autoUpdate`, `sw-chat-cache.js`, `offline.html`, manifest shortcuts for New Chat / Talk Live / Apex Council). Dev SW disabled intentionally to avoid Vite 8 HMR error.
- **3D & Rich Rendering:** `three`, `recharts`, `prism-react-renderer`, `react-markdown`, `remark-gfm`, `remark-math`, `rehype-katex`, `jspdf`, `xlsx`, `mammoth`, `dompurify`.

### Backend Layer (`server.ts` + `server/`)
- **Modular Routes (`server/routes/`):**
  1. `assetRoutes.ts` — external/private signed asset hosting & CDN manifest
  2. `creatorRewardsRoutes.ts` — server-verified milestone rewards (`subscribers`, `views`, `uploads`, `likes`, `published_urls`)
  3. `creatorTubeRoutes.ts` — channels, uploads, likes, comments, subscriptions, moderation strikes
  4. `gamePilotRoutes.ts` — paid-gated GamePilot catalog, telemetry (GSI), fair-play guard
  5. `mediaUploadRoutes.ts` — chunked persistent media uploads stored in Cloud SQL (`uploaded_media_assets` + `uploaded_media_chunks`)
  6. `publishedPageRoutes.ts` — custom URL publishing (`/p/:slug`), availability check, owner CRUD
  7. `pushRoutes.ts` — Web Push VAPID public key & subscriptions
  8. `socialRewardsRoutes.ts` — referrals, presence tracking, social rewards
- **Security Controls:** `requireAuth`, `requireOwnerAdmin`, AES-256-GCM key/payout/plugin vaults (`userKeyVault.ts`, `payoutVault.ts`), SSRF guards, rate limiters (`chatLimiter`, `billingLimiter`, `socialLimiter`, `mediaLimiter`, `ownerBackendLimiter`, `twoFactorLimiter`, `gamePilotLimiter`), VM-isolated JS code sandbox (`codeSandbox.ts`), strict Guest quota engine (5/day HttpOnly signed cookie).

### Dual Persistence Architecture
- **Cloud SQL PostgreSQL (17 tables via Drizzle ORM):** `users`, `friendships`, `social_stories`, `transactions`, `shared_showcase`, `announcements`, `chat_servers`, `chat_server_members`, `chat_server_messages`, `creator_channels`, `channel_followers`, `published_creations`, `studio_moderation_strikes`, `push_subscriptions`, `referral_sessions`, `uploaded_media_assets`, `uploaded_media_chunks`, `published_pages`, `creator_reward_claims`.
- **Cloud Firestore (`firestore.rules`):** Auth-scoped `userSettings`, `plannerTasks`, `sharedConversations`, `feedback`, and owner-admin inbox access with strict key allowlists and default-deny.

### Multi-Platform Packaging Targets
- Web / Cloud Run / Docker (`Dockerfile`)
- PWA (`vite.config.ts` + `public/offline.html`)
- Android / Capacitor (`android/`, `capacitor.config.ts`, `play-store/`)
- iOS / Capacitor (`ios/`, `app-store/`)
- Desktop / Electron (`desktop/`, `START_APEXNOVA.bat`, `START_APEXNOVA.command`)
- Microsoft Teams (`teams/`), itch.io / Netlify / Vercel / Railway / Render / Cloudflare Worker (`netlify.toml`, `vercel.json`, `railway.json`, `render.yaml`, `wrangler.toml`, `cloudflare-worker/`)
- Standalone ApexNova Tube sub-project (`apexnova-tube/` — separate source tree, zip archive locked behind `requireOwnerAdmin`)

---

## 3. Complete Feature Inventory (Classified 1–6)

Legend: **1 = Working** · **2 = Needs improvement** · **3 = Broken but repairable** · **4 = Blocked by missing credentials/external services** · **5 = Not implemented** · **6 = Cannot reasonably be supported**

### A. Core AI Intelligence & Chat Workspace
| Feature / Product | Implementation | Status | Dependencies & Production Needs |
|---|---|---|---|
| Streaming AI Chat (`/api/ai/chat/stream`, `ChatComposer.tsx`, `MessageItem.tsx`) | Live Gemini server proxy, Markdown/KaTeX/Prism rendering, Guest 5/day cookie quota | **1 (Working)** | `GEMINI_API_KEY` set; add `GUEST_GEMINI_API_KEY` to isolate guest quota |
| Adaptive Query Intelligence & TruthShield (`queryIntelligence.ts`, `truthShieldEngine.ts`) | Math/unit/letter pre-verifier, XHIGH reasoning routing | **1 (Working)** | Stage 32 passes |
| Multi-Model Selector & Provider Registry (`ProviderModelSelector.tsx`, `registry.ts`, `modelRouter.ts`) | Gemini live; OpenRouter & OpenAI supported via BYOK/server routes | **2 / 4** | OpenRouter & OpenAI server keys are `UNSET`; BYOK works for user-supplied keys |
| Paid Flagship Gemini Routing (`PAID_GEMINI_API_KEY`) | Flagged off in runtime env | **4 (Blocked)** | Needs billing-enabled paid Gemini key + `PAID_GEMINI_API_KEY=true` |
| BYOK Key Vaults (`ConnectGeminiKeyScreen.tsx`, `ConnectOpenAIKeyModal.tsx`, `ConnectOpenRouterKeyModal.tsx`, `userKeyVault.ts`) | AES-256-GCM encrypted per-user isolation | **2 (Needs improvement)** | Set persistent `PLUGIN_VAULT_SECRET` (32+ chars) so vault stays stable across restarts |
| Apex Council Multi-Mind Debate (`ApexCouncilModal.tsx`, `councilEngine.ts`) | 3-mind debate & consensus modal | **1 (Working)** | Powered by Gemini; stronger diversity when OpenRouter/OpenAI keys are set |
| File Upload & Document Parsing (`/api/ai/upload`, `fileParser.ts`) | Multer upload + PDF/XLSX/DOCX (`mammoth`, `xlsx` prototype guard) | **1 (Working)** | Stage 19 hardens XLSX parser |
| Hybrid RAG & Memory (`hybridRag.ts`, `/api/ai/extract-memory`) | Local/context memory extraction + citations | **1 (Working)** | Add server-backed vector persistence option if scaling large libraries |
| Experience Home Deck (`WorkspaceWelcomeView.tsx`, `src/data/experienceEngine.ts`) | 15 capability cards & personalized greeting | **3 (Repairable)** | **Stage 35 FAIL:** Card label says `Video Studio` instead of `ApexNova Flow Video` |
| Share Conversations (`ShareConversationModal.tsx`, `SharedConversationView.tsx`) | Public read-only `/s/*` links via Firestore rules & `shareStore.ts` | **1 (Working)** | Verified rules & UI |

### B. ApexNova Tube (`/tube/*`) & Creator Ecosystem
| Feature / Product | Implementation | Status | Dependencies & Production Needs |
|---|---|---|---|
| YouTube-style Feed, Shorts, Watch, Search, Voice Search, Channels (`ApexNovaTubePage.tsx`) | Full Cobalt Blue UI, cross-tab sync (`tubeSync.ts`), Shorts keyboard nav, Watch Later/History/Liked | **1 (Working)** | Stage 49 passes; keep cross-tab polling light at scale |
| Interactive Chapter Markers Timeline & Scrubber (`TubeWatchView.tsx`, `tubeChapters.ts`) | Description timestamp parser + auto-segmented chapters, hover tooltip, drag scrubber, clickable description timestamps, HUD toast | **1 (Working)** | Verified unit assertions & `tsc --noEmit` |
| Quick-Access Keyboard Shortcuts Overlay (`TubeShortcutsModal.tsx`) | Searchable Cobalt Blue modal (`?`), playback keys + `G`-chord Studio navigation | **1 (Working)** | Consolidate overlap with main app `KeyboardShortcutsModal.tsx` in Part 3 |
| Creator Studio (`TubeStudioView.tsx` — 2,134 LOC) | Dashboard, Content, Chunked Upload (150MB to Cloud SQL), Draft/Edit, Published Links, Customize, Rewards | **2 (Needs improvement)** | **`links` tab missing URL mapping** in `ApexNovaTubePage.tsx` `onTabChange`; unused `TUBE_TROPHY_TIERS` import |
| Gifts, AI Models & Trophies (`TubeRewardsView.tsx`, `creatorRewardsRoutes.ts`) | 14 server-verified Cloud SQL milestones + celebratory Framer Motion unlock spotlight & spark bursts | **1 (Working)** | Verified live HTTP (`200` catalog, `401` unauth status/claim) & Stage 50 |
| Legacy `CreatorStudioHub.tsx` (4,137 LOC) | Overlaps heavily with `TubeStudioView.tsx` | **2 (Needs improvement)** | Unify entry points so users don't see two different creator studios |
| Custom URL Publishing (`/p/:slug`, `PublishToUrlModal.tsx`, `PublishedPageViewer.tsx`, `publishedPageRoutes.ts`) | Live Cloud SQL slug publishing, availability checks, view counters, Cobalt Blue UI | **1 (Working)** | Add custom domain/subdomain guidance clearly since AI Studio serves path-based `/p/:slug` |
| Tube Source Download Protection (`/api/release/apexnova-tube.zip`) | Locked with `requireOwnerAdmin` (live HTTP `401` unauth) | **1 (Working)** | Standalone `apexnova-tube/dist/index.html` needs rebuild (`Stage 47 FAIL`) |

### C. Studios, Media Creation, Coding & 3D
| Feature / Product | Implementation | Status | Dependencies & Production Needs |
|---|---|---|---|
| Apex Studio IDE & Live Preview (`ApexStudioModal.tsx`, `StudioBuildProgressCard.tsx`, `codeSandbox.ts`) | AI code generation, file tree, live preview, Publish to URL | **1 (Working)** | Stage 37 & 43 verify VM sandbox timeout/isolation |
| 3D Website Builder & Templates (`ThreeSceneStudio.tsx`, `Website3DShowcase.tsx`, `src/data/web3dTemplates.ts`) | 4 Cobalt Blue starter templates + Three.js showcases | **3 (Repairable)** | **Stage 38 FAIL:** Restored `cobalt-product-stage` lacks Three.js `importmap` |
| Image / Vector / Visual Edit / Video / Storyboard / Music Studios (`VisualStudioModal.tsx`, `MediaCreationStudioModal.tsx`, `StickerGifStudio.tsx`) | Multi-modal studio modals + `/api/ai/image/*`, `/video/*`, `/music/*`, `/nano-banana-3` | **2 / 4** | Duplicate modals (`VisualStudio` 3,654 LOC vs `MediaCreationStudio` 2,452 LOC); real paid image/video/Lyria requires paid Gemini key |
| Voice & Live API (`LiveVoiceModal.tsx`, `ConversationalVoiceView.tsx`, `liveVoiceBridge.ts`, `voiceCleanup.ts`) | Full-screen live voice UI, Web Audio bus, TTS/STT routes, transcript cleanup | **1 / 4** | Works with Gemini key; strict NAT WebRTC relay needs `TURN_URL` credentials |
| Research, Notebook, Learning, Calm Planner & Productivity (`ResearchStudioModal.tsx`, `NotebookStudioModal.tsx`, `LearningStudioModal.tsx`, `CalmPlannerModal.tsx`, `ProductivityHubModal.tsx`, `GoalWorkflowModal.tsx`) | Deep research polling, flashcards/tutor, Firestore-synced planner tasks, Docs/Sheets/Slides export | **1 (Working)** | Consider unifying discoverability from `CommandCenterModal` |
| Google Workspace Hub (`GoogleWorkspaceHubModal.tsx`, `googleWorkspaceClient.ts`) | Client integration surface for 14 Google Workspace apps | **4 (Blocked)** | Requires client OAuth setup/user consent before real Workspace reads/writes |
| Maps Explorer & Inline Maps Cards (`MapsExplorerModal.tsx`, `InlineChatMapsCard.tsx`) | `@vis.gl/react-google-maps` + `/api/ai/maps-grounding` | **4 (Blocked)** | `VITE_GOOGLE_MAPS_API_KEY` is `UNSET` |
| GitHub Repo Sync (`GitHubSyncModal.tsx`, `githubService.ts`) | OAuth repo sync flow | **4 (Blocked)** | `GITHUB_CLIENT_ID` & `GITHUB_CLIENT_SECRET` are `UNSET` |

### D. Social, Comms, Multiplayer, Gaming & Community
| Feature / Product | Implementation | Status | Dependencies & Production Needs |
|---|---|---|---|
| Multiplayer Chat Servers, DMs & Calls (`MultiplayerHubModal.tsx` — 4,555 LOC, `multiplayerHub.ts`, `commsStore.ts`) | Invite codes, AI co-host, reactions, replies, mute/block/report, STUN WebRTC signaling | **2 (Needs improvement)** | Very large single component; `TURN_URL` unset for cross-NAT reliability |
| Social Friends, Stories & Unique `@username` (`SocialFriendsPanel.tsx`, `UsernameClaimModal.tsx`) | Friendships, 24h stories, trusted circle, reserved founder handle | **1 (Working)** | Stages 13 & 18 pass |
| Community Hub & Sandboxed Plugins (`CommunityHubModal.tsx`, `pluginRuntime.ts`, `communityHubStore.ts`) | Plugin catalog, SSRF guards, live sandbox execution, admin approval | **1 (Working)** | Stages 1–4, 6, 8 pass |
| ApexNova GamePilot (`GamePilotModal.tsx`, `gamePilotRoutes.ts`, `gamePilotService.ts`) | Paid subscription gate, telemetry GSI adapters, fair-play guard, approve/stop controls | **1 (Working)** | Stage 44 passes; live `200` catalog |
| Waiting Arcade & Website Mini-Games (`WaitingArcadeModal.tsx`, `WebsiteMiniGames.tsx`) | Embedded browser games during AI waits/marketing site | **1 (Working)** | Cleanly sandboxed |
| News Feed (`NewsFeedModal.tsx`) | Live announcements & feed | **1 (Working)** | Stage 42 passes |

### E. Monetization, Accounts, Owner Admin, Compliance & Offline
| Feature / Product | Implementation | Status | Dependencies & Production Needs |
|---|---|---|---|
| Firebase Auth, Profiles, Terms & Account Deletion (`AuthTermsModal.tsx`, `UserProfileModal.tsx`, `DeleteMyDataModal.tsx`, `PrivacyPolicyView.tsx`, `TermsOfServiceView.tsx`) | Verified email admin checks, `/privacy`, `/terms`, `/delete-account` | **1 (Working)** | Stages 22, 39, 40 pass |
| Feedback Hub & Owner Inbox (`FeedbackModal.tsx`) | Area tags, quick-idea templates, mood ratings, char counter, live inbox search, mailto fallback | **1 (Working)** | Stage 50 passes |
| Owner Backend & 2FA (`OwnerBackendPanel.tsx`, `OwnerTwoFactorModal.tsx`, `ownerTwoFactor.ts`) | Live presence, subscriber management, founder code, 2FA | **4 (Blocked)** | `FOUNDER_CODE` and `OWNER_2FA_PIN` are `UNSET` in runtime env |
| Shop, Regional Pricing, UPI & Crypto Ledger (`ShopModal.tsx` — 3,599 LOC, `FinancialsPanel.tsx`, `payoutVault.ts`) | Auth-gated UPI intent/UTR lock, owner confirmation, EVM crypto validators | **4 (Blocked for live money)** | `MERCHANT_UPI_ID` and `PAYOUT_VAULT_SECRET` are `UNSET` |
| Google Play Billing & AdMob (`playBillingService.ts`, `playBillingAndAds.ts`, `PlayStoreComplianceModal.tsx`, `PlayStoreSelfTestModal.tsx`) | Service scaffolding & self-test UI | **4 (Blocked)** | `GOOGLE_PLAY_SERVICE_ACCOUNT_JSON` and `ADMOB_PUBLISHER_ID` are `UNSET` |
| Web Push Notifications (`pushRoutes.ts`, `pushService.ts`) | Auto-generates ephemeral VAPID keys if blank | **2 (Needs improvement)** | Set persistent `VAPID_PUBLIC_KEY` / `VAPID_PRIVATE_KEY` so subscriptions survive restarts |
| External Asset Hosting & CDN (`assetRoutes.ts`, `assetStorageService.ts`) | Signed URLs & provider abstraction (`r2`/`s3`/`gcs`/`firebase`/`local`) | **2 / 4** | Falls back to local because `R2_*`, `S3_*`, `GCS_BUCKET`, `ASSET_CDN_BASE_URL` are `UNSET` |
| Offline Engine & Vault (`OfflineHubModal.tsx`, `offlineEngine.ts`, `offlineVault.ts`, `swChatCache.js`) | Workbox PWA + offline chat cache + local fallback tools | **1 (Working)** | Stage 25 & 43 pass |
| Release Bundles & Store Packaging (`scripts/build-*.mjs`, `release/`, `apexnova-tube/dist/`) | Build scripts exist in `package.json` | **3 (Repairable)** | **9 test failures** due to missing generated artifacts in `release/` and `apexnova-tube/dist/` |

---

## 4. Exact Root Causes of All 11 Failing Tests (`tests/apexnova.test.mjs`)

| Stage(s) | Exact Failure | Category | Part 2 Action |
|---|---|---|---|
| **Stage 35** | `HOME_ACTION_CARDS must feature ApexNova Flow Video` | **3 — Repairable code mismatch** | Restore exact card label `ApexNova Flow Video` in `src/data/experienceEngine.ts` |
| **Stage 38** | `cobalt-product-stage must declare Three.js importmap` | **3 — Repairable code mismatch** | Restore Three.js `importmap` inside `cobalt-product-stage` starter in `src/data/web3dTemplates.ts` |
| **Stages 16, 26, 27, 28, 31, 33, 34, 46** | Missing `release/assets/app-icon-1024.png`, `release/apexnova-itch-web.zip`, `release/STORE_METADATA.json`, `release/TARGETS_INDEX.json` | **3 — Missing generated build artifacts** | Run `npm run build:all-targets` / targeted release generator scripts & re-verify |
| **Stage 47** | Missing `apexnova-tube/dist/index.html` | **3 — Missing generated build artifact** | Run `npm run build:apexnova-tube` & verify archive stays owner-locked |

---

## 5. Interaction & Code Hygiene Audit Findings

1. **URL routing bug in `TubeStudioView` → `ApexNovaTubePage`:** `TubeStudioTab` includes `'links'` (Published Links), but `onTabChange` in `ApexNovaTubePage.tsx` and `sectionToPath` / `sectionToStudioTab` do not map `/tube/links` or `/tube/studio/links` yet.
2. **Unused import:** `TUBE_TROPHY_TIERS` imported in `src/components/tube/TubeStudioView.tsx` (replaced by live `<TubeRewardsView />`).
3. **Duplicate / overlapping UX:**
   - `CreatorStudioHub.tsx` (4,137 LOC) vs `ApexNovaTubePage.tsx` + `TubeStudioView.tsx` (3,801 LOC combined)
   - `VisualStudioModal.tsx` (3,654 LOC) vs `MediaCreationStudioModal.tsx` (2,452 LOC)
   - `KeyboardShortcutsModal.tsx` vs `TubeShortcutsModal.tsx`
4. **Monolith risk:** `src/App.tsx` (9,754 LOC) and `server.ts` (5,728 LOC) increase regression risk and bundle size; incremental extraction (not big-bang rewrite) is recommended.
5. **No fake buttons or dead links detected:** `0` empty `onClick={() => {}}` and `0` `href="#"` links across `src/components/`.
6. **External env secrets gap:** 23 optional/production env vars are currently `UNSET` (details in Section 3). None are leaked to client bundles.

---

## 6. Prioritized Implementation Master Plan (Parts 2–5)

### Part 2 — Repairs, Contract Fixes & Build Greenlight (Highest Priority)
1. Fix **Stage 35** (`src/data/experienceEngine.ts`: restore `ApexNova Flow Video` label & verify all expected card labels).
2. Fix **Stage 38** (`src/data/web3dTemplates.ts`: restore full Three.js `importmap` scene template for `cobalt-product-stage`).
3. Fix `/tube/links` routing mismatch in `src/config/brand.ts` + `ApexNovaTubePage.tsx` and remove unused `TUBE_TROPHY_TIERS` import in `TubeStudioView.tsx`.
4. Rebuild release artifacts (`npm run build:apexnova-tube` and `release/` targets via `package.json` scripts) while preserving owner-only protection on `/api/release/apexnova-tube.zip`.
5. Target: **58 / 58 PASS** on `tests/apexnova.test.mjs`, `tsc --noEmit` 0 errors, `vite build` green.

### Part 3 — UX Consolidation, Account Cohesion & ApexNova Tube Polish
1. Unify entry points between `CreatorStudioHub.tsx` and `ApexNovaTubePage.tsx` so creators have one clear Cobalt Blue studio flow.
2. Clarify `VisualStudioModal` vs `MediaCreationStudioModal` navigation labels/tabs or bridge them into a single tabbed Media Lab.
3. Add explicit in-UI "Requires key / setup" honest badges wherever env credentials (`Maps`, `OpenRouter`, `OpenAI`, `GitHub`, `Workspace`, `UPI/Play Billing`) are unset — zero misleading buttons.
4. Connect unlocked AI model gifts from `creator_reward_claims` directly into the chat model selector (`ProviderModelSelector.tsx`) so rewards visibly unlock models right inside chat.
5. Cross-link main app `KeyboardShortcutsModal.tsx` with `TubeShortcutsModal.tsx`.

### Part 4 — Architecture Modularization, Offline & Performance
1. Extract domain routes from `server.ts` into `server/routes/` (payments, comms/servers, community, auth/2FA, AI chat/media) following the existing clean pattern of the 8 modular route files.
2. Extract major view state & modal wiring out of `src/App.tsx` into focused hooks/containers without changing behavior.
3. Split the largest components (`MultiplayerHubModal.tsx`, `ShopModal.tsx`, `TubeStudioView.tsx`) into focused sub-views with lazy `React.lazy()` code-splitting to shrink initial bundle size.
4. Harden offline persistence (verify Workbox fallback, queued offline messages/drafts, clear sync status).

### Part 5 — Production Hardening, Security, Credentials & Store Readiness
1. Configure persistent production secrets (never committed): `PLUGIN_VAULT_SECRET`, `PAYOUT_VAULT_SECRET`, `FOUNDER_CODE`, `OWNER_2FA_PIN`, `VAPID_PUBLIC_KEY`/`VAPID_PRIVATE_KEY`, `GUEST_GEMINI_API_KEY`, `PAID_GEMINI_API_KEY`, optional `OPENROUTER_API_KEY` / `OPENAI_API_KEY`.
2. Configure external services where desired: `VITE_GOOGLE_MAPS_API_KEY`, `GITHUB_CLIENT_ID`/`SECRET`, `GOOGLE_PLAY_SERVICE_ACCOUNT_JSON`, `ADMOB_PUBLISHER_ID`, `MERCHANT_UPI_ID`, `TURN_URL`, and `R2`/`S3`/`GCS` CDN storage.
3. Run full end-to-end mobile (360px) & desktop QA, Play Store / App Store compliance checks, CSP & rate-limit audit, and bundle size verification.

---

## 7. Saved Project State (Ready for Part 2)

- **Completed before Part 1:** ApexNova Tube Cobalt Blue re-skin, owner-only `apexnova-tube.zip` lock (`401`), live cross-tab sync, Cloud SQL `creator_reward_claims` table + server-verified rewards API, `TubeRewardsView` celebratory Framer Motion unlock animations, `TubeWatchView` interactive chapter markers timeline & scrubber, `TubeShortcutsModal` searchable overlay & `G`-chord nav, upgraded `FeedbackModal` with area context & live owner inbox search.
- **Completed in Part 1:** Full codebase & env inspection, 242-endpoint & 17-table audit, live HTTP checks, full 58-stage test execution (`47 PASS / 11 FAIL` pinpointed), complete classified feature inventory, and saved master plan (`/docs/AUDIT_PART_1_MASTER_PLAN.md`).
- **Pending (starting in Part 2):** Stage 35 & Stage 38 repairs, `/tube/links` route fix, unused import cleanup, rebuilding `release/` & `apexnova-tube/dist/` artifacts to reach `58 / 58 PASS`, followed by UX consolidation, reward-to-model-picker wiring, and incremental modularization.
