# Chosen Ones Shared Space & Online Member Finder

The legacy standalone `/lounge` route has been completely removed and replaced with two focused social presence features governed by strict Firestore security rules.

## 1. Exclusive Chosen Ones Shared Space (Settings Only)

- **Creator Management (`/admin` → Chosen Ones tab)**:
  - The Creator can add Chosen Ones either by entering an email address (with an optional note) or via one-click **Add as Chosen One** directly from the registered users list, and can revoke access at any time.
  - Granting access writes `vipInvites/{emailKey}` and `roles/{uid}` (`role: 'vip'`); revoking deletes both plus `chosenCircle/{uid}` immediately.
- **Settings Visibility (`components/SettingsHubView.tsx` + `components/ChosenOnesSpaceCard.tsx`)**:
  - Strictly gated via `canAccessChosenSpace(userRole)` (`admin` or `vip`). Regular listeners never see this section or gain read access to `chosenCircle`.
  - Displays live online status (with automatic 2-minute staleness expiration via `deriveChosenMemberStatus`), current app section, custom status text editor, total listening minutes/plays, and currently playing track with one-click **Listen Along**.

## 2. Live Online Member Finder

- **Non-PII Directory (`onlineDirectory` collection)**:
  - Stores only non-sensitive display names, role badge (`Creator`, `Chosen One`, `Member`), active status (`listening` or `browsing`), current section, active track title/artist/cover, and freshness timestamp — never email addresses or private identifiers.
- **Searchable Directory (`components/OnlineMemberFinderCard.tsx` & `/admin` → Online Members)**:
  - Uses `searchOnlineMembers()` (`lib/rbac.ts`) to filter out sessions older than 5 minutes, deduplicate multi-tab sessions for the same user (preferring active listening sessions), and match queries across member name, badge, song title, artist, or studio section.

## 3. Security Model (`firestore.rules`)

- `users/{userId}` and subcollections (`tracks`, `playlists`, `listeningEvents`): Strictly isolated to the document owner (`request.auth.uid == userId`), with Creator read-only visibility on `/users`.
- `roles` & `vipInvites`: Creator-managed only (`isAdmin()`); zero self-assignment possible.
- `chosenCircle`: Readable and writable strictly by the Creator or verified Chosen Ones (`roles/{uid}.role == 'vip'` or matching `vipInvites/{emailKey}.role == 'vip'`).
- `onlineDirectory`: Readable by signed-in users; validated non-PII heartbeats only.
- `analyticsEvents`, `presence`, `activityLogs`, `feedback`: Client create-only; read/list/delete strictly restricted to Creator `isAdmin()`.
