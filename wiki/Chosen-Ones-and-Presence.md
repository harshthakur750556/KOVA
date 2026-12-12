# Chosen Ones Shared Space & Online Member Finder

The legacy standalone `/lounge` route has been completely removed and replaced with two focused social presence features governed by strict Firestore security rules.

## 1. Exclusive Chosen Ones Shared Space (Settings Only)

- **Creator Management (`/admin` → Chosen Ones tab)**:
  - The Creator can add Chosen Ones either by entering an email address (with an optional note) or via one-click **Add as Chosen One** directly from the registered users list, and can revoke access at any time.
  - Granting access writes `vipInvites/{emailKey}` and `roles/{uid}` (`role: 'vip'`); revoking deletes both plus `chosenCircle/{uid}` immediately.
- **Settings Visibility (`components/SettingsHubView.tsx` + `components/ChosenOnesSpaceCard.tsx`)**:
  - Strictly gated via `canAccessChosenSpace(userRole)` (`admin` or `vip`). Regular listeners never see this section or gain read access to `chosenCircle`.
  - Displays live online status (with automatic 2-minute staleness expiration via `deriveChosenMemberStatus`), current app section, custom status text editor, total listening minutes/plays, and currently playing track with one-click **Listen Along**.

## 2. Live Online Member Finder (Role-Restricted)

**Find Online Members** is **completely hidden from the general public and regular users (`user` role)** both in UI (`SettingsHubView.tsx` + `OnlineMemberFinderCard.tsx`) and in `firestore.rules`:

- **Chosen Ones (`vip` role)**: Can search strictly **other live online Chosen Ones and the Creator** via `subscribeChosenCircle()` + `searchChosenOnlineMembers()`. Regular users and unlogged guests are never exposed to Chosen Ones.
- **Creator (`admin` role)**: Can search **all active listeners across KOVA** in Settings and `/admin` → Online Members via `subscribeOnlineDirectory()` + `searchOnlineMembers()` — including Chosen Ones, signed-in members, and not-logged-in **Guest** sessions.
- **Non-PII Directory (`onlineDirectory` collection)**:
  - Stores only non-sensitive display names (or `'Guest Listener'`), role badges (`Creator`, `Chosen One`, `Member`, `Guest`), active status (`listening` or `browsing`), current section, active track title/artist/cover, and freshness timestamp — never email addresses or private identifiers.
  - `searchOnlineMembers()` (`lib/rbac.ts`) excludes sessions older than 5 minutes and deduplicates multi-tab sessions for signed-in users (preferring active listening sessions).

## 3. Security Model (`firestore.rules`)

- `users/{userId}` and subcollections (`tracks`, `playlists`, `listeningEvents`): Strictly isolated to the document owner (`request.auth.uid == userId`), with Creator read-only visibility on `/users`.
- `roles` & `vipInvites`: Creator-managed only (`isAdmin()`); zero self-assignment possible.
- `chosenCircle`: Readable and writable strictly by the Creator or verified Chosen Ones (`roles/{uid}.role == 'vip'` or matching `vipInvites/{emailKey}.role == 'vip'`).
- `onlineDirectory`: Validated non-PII heartbeats write-allowed for active sessions (including unlogged guests); **reads and deletes are strictly restricted to Creator `isAdmin()`**.
- `analyticsEvents`, `presence`, `activityLogs`, `feedback`: Client create-only; read/list/delete strictly restricted to Creator `isAdmin()`.
