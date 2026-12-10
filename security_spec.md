# KOVA Firestore Security Specification

## Data Invariants
1. Default-deny catch-all (`/{document=**}`) blocks all unmatched collections.
2. Primary Admin (`harshthakur750556@gmail.com`) requires BOTH exact email match AND `request.auth.token.email_verified == true`.
3. Users can NEVER create, modify, or self-assign entries in `/roles/{uid}` or `/vipInvites/{inviteId}`. Only verified Admins can mutate RBAC records.
4. PII Isolation: `/users/{userId}` (containing `email`) is readable ONLY by `isOwner(userId)` or `isAdmin()`.
5. Admin Analytics Isolation: `/presence/{sessionId}`, `/activityLogs/{logId}`, and `/feedback/{feedbackId}` cannot be read or listed by regular users or VIPs—only verified Admins.
6. VIP Lounge Isolation: `/loungeProfiles/{userId}` and `/loungeMessages/{messageId}` are strictly restricted to verified VIPs and Admins (`isVipOrAdmin()`). Revoking a user's VIP role immediately blocks all reads and writes.
7. Identity & Schema Integrity: Every `create` and `update` enforces `hasAll` + `hasOnly`, bounded string sizes, regex document IDs, and owner/author UID equality.

## Dirty Dozen Adversarial Payloads (Must Return PERMISSION_DENIED)
1. **Unverified Admin Email Spoof**: Auth token has `email: "harshthakur750556@gmail.com"`, `email_verified: false` reading `/presence` -> DENIED.
2. **Self-Role Escalation**: Regular user writing `/roles/{selfUid}` with `{ role: "admin" }` -> DENIED.
3. **Self-VIP Invite Creation**: Regular user writing `/vipInvites/{selfEmailKey}` -> DENIED.
4. **Regular User Reading Admin Presence**: Authenticated standard user listing `/presence` -> DENIED.
5. **Regular User Reading Activity Logs**: Authenticated standard user listing `/activityLogs` -> DENIED.
6. **Regular User Entering VIP Chat**: Authenticated standard user reading or writing `/loungeMessages/{id}` -> DENIED.
7. **Regular User Reading VIP Insights**: Authenticated standard user listing `/loungeProfiles` -> DENIED.
8. **Author UID Spoofing in VIP Chat**: VIP user creating `/loungeMessages/{id}` with `authorUid != request.auth.uid` -> DENIED.
9. **Shadow Field Injection**: VIP user adding `"isAdmin": true` to `/loungeProfiles/{uid}` -> DENIED (`hasOnly`).
10. **PII Cross-Read**: User A reading `/users/{userB}` -> DENIED.
11. **Oversized Payload / ID Poisoning**: Creating `/loungeMessages/{200-char-id}` or `text` > 1000 chars -> DENIED.
12. **Chat History Tampering**: VIP user updating an existing message in `/loungeMessages/{id}` -> DENIED.
