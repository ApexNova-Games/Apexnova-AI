# ApexNova AI — Security & Release Walkthrough

## Security Summary

1. **Isolated VM Code Sandbox (`/server/codeSandbox.ts`)**
   - Eliminated host-realm closure leakage by moving module registration, `assert`, `expect`, `describe`/`test`/`it`, and `console` implementations purely inside the V8 VM realm with `Object.create(null)` global prototype and `vm.compileFunction(..., { parsingContext: context })`.
   - Disabled string/WASM code generation (`codeGeneration: { strings: false, wasm: false }`), blocking dynamic `eval()` and `new Function()` escapes.
   - Executed entry modules inside `vm.Script.runInContext(context, { timeout: timeoutMs, breakOnSigint: true })` so runaway infinite loops are deterministically terminated while clearing the temporary entrypoint property before user code executes.

2. **Creator Video Promotion Payment Integrity (`/server.ts`)**
   - Removed immediate simulated `'promoted'` activation for non-owner users on `POST /api/creator/creations/:id/promote`.
   - Enforced strict payment reference format checks (`validateUpiTransactionIdFormat` for Web UPI UTRs, minimum token length for Google Play purchase tokens) and matched existing verified ledger transactions.
   - Returned HTTP `202` (`pendingVerification: true`) until transaction confirmation is verified, keeping client UI state in `CreatorStudioHub.tsx` truthful.

3. **Music Commercial Licensing & Subscription Entitlement Integrity (`/server.ts`, `/server/ownerBackendStore.ts`)**
   - Unified `/api/ai/music/song` commercial rights gating onto `getEffectiveUserSubscription` (including verified Google Play entitlements, expiry checks, and Owner/Founder checks).
   - Server-enforced subscription checks on all `/api/gamepilot/*` routes (`requireAuth` + `requireGamePilotEntitlement`) returning `401` when unauthenticated and `403 SUBSCRIPTION_REQUIRED` when free/expired/revoked.

4. **ApexNova GamePilot Fair-Play Guardrails (`/server/gamePilotService.ts`)**
   - Rejects prompts or automation goals involving aimbots, wallhacks, memory injection, packet spoofing, or anti-cheat bypasses (`400 FAIR_PLAY_BLOCKED`).
   - Disables input automation plans on competitive online titles (League of Legends, Dota 2) while limiting Mode E (`Permitted Automation`) to explicitly user-approved local study/Singleplayer workflows with an instant Emergency Stop control.

## PoC Verification

- **PoC 1 — VM Sandbox Prototype / Constructor Escape**: Attempted `this.constructor.constructor('return typeof process')()`, `assert.ok.constructor.constructor('return process.env')()`, and `Error` prototype constructor escapes inside `executeCodeInIsolatedSandbox`. Verified host `process` and `MY_OPENROUTER_API_KEY` / secrets are completely inaccessible.
- **PoC 2 — VM Sandbox Infinite Loop DoS**: Executed `while (true) {}` with `timeoutMs: 300`; verified V8 terminates execution cleanly with a timeout security block.
- **PoC 3 — GamePilot Unauthorized & Revoked Subscription Access**: Verified `GET /api/gamepilot/session` returns `401`, forged bearer tokens return `401`/`403`, invalid GSI webhook tokens return `401`, and revoking a `plus` tier subscription immediately drops `getEffectiveUserSubscription().isActive` to `false` (`tier: 'free'`).
