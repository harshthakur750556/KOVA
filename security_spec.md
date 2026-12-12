# KOVA Firestore Security Specification

## Core Security Invariants
1. **Default Deny**: Every unmatched path denies read and write (`allow read, write: if false`).
2. **Primary Creator Sovereignty**: Only the verified Creator Google account (`harshthakur750556@gmail.com` with `email_verified == true`) satisfies `isAdmin()`.
3. **Zero Privilege Escalation**: `/roles/{userId}` and `/vipInvites/{inviteId}` can only be created, updated, or deleted by `isAdmin()`.
4. **Personal Vault Isolation**: `/users/{userId}` and all subcollections (`tracks`, `playlists`, `listeningEvents`) are readable/writable strictly by `isOwner(userId)` (with `isAdmin()` read-only on `/users`).
5. **Write-Only Telemetry & Vercel Analytics**: `/presence`, `/activityLogs`, `/feedback`, and `/analyticsEvents` accept validated client writes while `get`, `list`, and `delete` are strictly restricted to `isAdmin()`.
6. **Chosen Ones Shared Space Isolation**: `/chosenCircle/{userId}` is strictly restricted to the Creator and approved Chosen Ones (`isChosenOrAdmin()`). Revoking a user's invite/role immediately denies all reads and writes.
7. **Creator-Only Global Online Member Directory**: `/onlineDirectory/{sessionId}` stores non-PII live session heartbeats from all active visitors (signed-in members, Chosen Ones, and not-logged-in guests), while `read` and `delete` are strictly restricted to `isAdmin()`. Chosen Ones search strictly other online Chosen Ones & Creator via `/chosenCircle/{userId}`; general public/regular consumers have zero access to Find Online Members.

## Attack Scenarios Verified Denied
1. Unauthenticated read of `/users`, `/roles`, `/vipInvites`, `/presence`, `/activityLogs`, `/analyticsEvents`, `/chosenCircle`, or `/onlineDirectory` -> DENIED.
2. Regular user or Chosen One reading `/onlineDirectory` -> DENIED (`isAdmin()`).
3. Regular user self-assigning `role: "vip"` or `"admin"` in `/roles/{uid}` -> DENIED.
4. Regular user listing `/chosenCircle` -> DENIED (`isChosenOrAdmin()`).
5. Chosen One writing to another user's `/chosenCircle/{otherUid}` -> DENIED (`isOwner(userId)`).
6. Regular user or Chosen One reading `/analyticsEvents` -> DENIED (`isAdmin()`).
7. Oversized payload or invalid ID format -> DENIED.
