# ApexNova AI — Firestore Security Specification

## 1. Data Invariants
1. Every document across `/users/{userId}` and all subcollections (`projects`, `conversations`, `messages`, `memories`, `prompts`) is strictly owned by `{userId}` and requires `request.auth.uid == userId`, `request.auth.token.email_verified == true`, and `data.ownerId == request.auth.uid`.
2. Messages inside `/users/{userId}/conversations/{conversationId}/messages/{messageId}` can only be read, created, updated, or deleted if the parent conversation document exists and has `ownerId == request.auth.uid` (Master Gate).
3. Document IDs (`userId`, `projectId`, `conversationId`, `messageId`, `memoryId`, `promptId`) must satisfy `^[a-zA-Z0-9_\-]+$` and length `<= 128`.
4. All strings and arrays enforce strict upper bounds to prevent resource exhaustion / Denial of Wallet.
5. `ownerId` and `createdAt` are immutable after creation; `createdAt == request.time` on create, `updatedAt == request.time` on update.
6. Every `allow list` explicitly evaluates `isOwner(userId) && resource.data.ownerId == request.auth.uid` without `get()`/`exists()` calls.

## 2. Dirty Dozen Adversarial Payloads (Must Return PERMISSION_DENIED)
1. **Cross-Tenant Read**: User B attempts `get` on `/users/userA/conversations/conv1`.
2. **Identity Spoofing on Create**: User A creates `/users/userA/projects/p1` with `ownerId: "userB"`.
3. **Unverified Email Write**: Authenticated user with `email_verified: false` attempts to write settings.
4. **Shadow Ghost Field Injection**: User A creates a `Memory` with extra field `isAdmin: true`.
5. **Immutable Field Tampering**: User A updates a `Conversation` attempting to change `createdAt` or `ownerId`.
6. **Client Timestamp Forgery**: User A creates a `Project` with a backdated client timestamp instead of `request.time`.
7. **ID Poisoning**: User A attempts to create a `Project` with document ID containing spaces, slashes, or length > 128.
8. **Orphaned Message Write**: User A creates a `Message` under a non-existent `conversationId`.
9. **Oversized Content Exhaustion**: User A creates a `Memory` with `content` > 1000 chars.
10. **Unbounded Array Injection**: User A creates a `Message` with `sources` list length > 20.
11. **Value Poisoning on Update**: User A updates `Conversation.pinned` to a string `"true"` instead of boolean.
12. **Blanket List Scraping**: User B attempts `list` on `/users/userA/memories`.
13. **Feedback Cross-User PII Leak**: Non-owner User B attempts `get` or `list` on User A's `/feedback/{feedbackId}` document.
14. **Feedback Privilege Escalation**: Non-owner User A attempts to create feedback with `status: "resolved"` or non-empty `adminNote`, or attempts to `update` status/adminNote.
15. **Admin Email Spoofing**: Unverified account (`email_verified: false`) attempts admin read/update on `/feedback/{feedbackId}`.
16. **Self-Granted Subscription / Pass**: Non-owner User A attempts to create or update `/user_entitlements/userA` to set `tier: "ultra"` or inflate `visualCredits`.
17. **Order Auto-Activation Forgery**: Non-owner User A attempts to create `/shop_orders/{orderId}` with `status: "active"` instead of `"pending"`.
18. **Direct Payout Hijack**: Non-owner User A attempts to modify `/shop_config/default` (`upiId`, `paypalMeUrl`, or `stripePaymentLink`) to redirect payments away from the owner.
19. **Catalog Price Tampering**: Non-owner User A attempts to create, update, or delete `/shop_items/{itemId}` to set `priceCents: 0`.
20. **Cross-Buyer Order PII Leak**: Non-owner User B attempts `get` or `list` on User A's `/shop_orders/{orderId}` containing `buyerEmail` and `paymentReference`.
21. **Terminal Order State Re-Open**: Non-owner User A attempts to update an already `"active"`, `"rejected"`, or `"refunded"` `/shop_orders/{orderId}` back to `"pending"` or `"cancelled"`.
22. **Cross-Tenant Planner Read/Write**: User B attempts `get`, `list`, or `write` on User A's `/users/userA/planner_tasks/{taskId}`.
23. **Planner Duration / Energy Poisoning**: User A attempts to create a `PlannerTask` with `durationMinutes: 99999` or invalid `energy: "superhuman"`.


