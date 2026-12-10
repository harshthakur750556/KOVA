# API Reference

25 route handlers under `app/api/`. All of them:

- return JSON (`{ ok, ... }` on success, `{ ok: false, error: '…' }` or `{ error }` on failure);
- clamp and validate every input (`title` ≤ 180 chars, `artist` ≤ 140, numeric params defaulted);
- never echo environment values or third-party keys;
- set `Content-Type: application/json` unless they stream (`audio-proxy`).

`Authorization: Bearer <firebase-id-token>` marks a route as session-gated; the token is verified
server-side by `verifyFirebaseRequest()` in `lib/server-auth.ts`, which reads the Firestore record over
REST — no admin SDK in the bundle.

---

## Resolution and playback

### `GET /api/full-audio`

The main resolver. Returns verified, full-length playback candidates.

| Query | Type | Default | Notes |
|---|---|---|---|
| `title` | string | — | Required, ≤180 chars |
| `artist` | string | `''` | ≤140 chars |
| `duration` | number | — | Expected seconds; values ≤20 are ignored |
| `order` | csv | — | Source priority, e.g. `jiosaavn,audius,youtube_music` |
| `addons` | csv | — | Extra addon base URLs, sanitised by `sanitizeAddonUrl()` |
| `preferredSource` | id | — | Force a source first |
| `broad` | `1` | off | Second-pass, looser matching |
| `bypassCache` | `1` | off | Skip the server cache |

```json
{
  "ok": true,
  "directAudioUrl": "https://…/song.flac",
  "directAudioCandidates": [{ "url": "…", "sourceId": "jiosaavn", "sourceLabel": "JioSaavn" }],
  "sourceId": "jiosaavn",
  "sourceLabel": "JioSaavn",
  "videoIds": ["dQw4w9WgXcQ"],
  "primaryVideoId": "dQw4w9WgXcQ",
  "durationSec": 214,
  "verifiedFull": true
}
```

Failure returns the same shape with `ok: false` and every field nulled, status `502`. The client treats
"no candidates" as a first-class outcome, not an exception.

### `GET /api/audio-resolve`

Lightweight sibling of `full-audio`: `?title=&artist=` → `{ ok, streamUrl, videoIds }`. Used when only a
quick answer is needed (e.g. pre-warming a video id for the widget).

### `GET /api/audio-proxy`

Streams audio bytes. `?url=` must pass the host allow-list and the private-network guard, then the
response is forwarded with `Range`, `If-Range`, `Content-Range`, `ETag`, `206` and `Accept-Ranges`
preserved. Returns `403` for a disallowed host, `502` if the upstream fails.

The abort timer guards *connection setup only*: 12 s, cleared the moment response headers arrive.
Aborting the body would cut playback mid-track on a slow link, which is exactly the bug an earlier
25 s whole-request timer caused. `X-Accel-Buffering: no` keeps proxies from buffering the stream, and
`runtime = 'nodejs'` with `dynamic = 'force-dynamic'` keeps the handler from being cached.

### `GET /api/video`

`?title=&artist=&duration=` → official music video candidates for video mode (`VideoQuality`).

### `GET /api/lyrics`

`?title=&artist=&duration=` → `{ ok, lrc, plain, sourceLabel }`.

Resolution order: **LRCLIB `/api/get`** (exact) → **LRCLIB `/api/search`** (fuzzy, picks the closest
duration) → **lyrics.ovh** (unsynced plain text). `duration` matters: it disambiguates covers and live
versions, which is why the client always sends it.

---

## Discovery

### `GET /api/search`

| Query | Values |
|---|---|
| `q` | Query string |
| `mode` | `song` \| `artist` \| `album` \| `all` |
| `limit` | clamped page size |

```json
{ "ok": true, "query": "…", "mode": "all", "tracks": [], "artists": [], "albums": [] }
```

Ranking happens in `lib/search-engine.ts` (typo tolerance, unicode folding), not in the handler.

### `GET /api/catalog`

Home and category feeds. `?category=&vibe=&genreId=&genreLabel=&offset=&limit=&fresh=1`.
The `fresh` flag bypasses the in-process cache and is used by the manual "Sync live" button.

### `GET /api/album`, `GET /api/artist`

`album?id=&title=&artist=&coverUrl=`, `artist?name=&id=`. Both fall back to a live lookup when the id is
unknown, so a shared link with only a name still resolves.

### `POST /api/recommendations`

Body: the seed track plus listening signals. Returns scored candidates; scoring lives in
`lib/recommendation-engine.ts` so it can be unit tested and reused by the endless mix.

### `GET /api/playlists/live-default`

`?fresh=1` forces a refresh, `?url=` imports a specific curated playlist. Used for first run and for
"editor's" collections.

### `POST /api/harvest`

Body: `{ provider, url, tracks? }`. Detects Spotify, YouTube, Apple Music, TIDAL, SoundCloud and M3U
links, extracts the tracklist, and returns normalised tracks. No auth: it is read-only scraping of a
public list.

---

## Account and sync

### `POST /api/playlists/sync` — session

Body: the imported playlist. Writes through to Firestore on the caller's behalf, including
`autoSync` refresh timestamps.

### `GET /api/auth/role` — session

```json
{ "ok": true, "email": "…", "role": "user" | "vip" | "admin", "verified": true }
```

The client never derives a role by itself; it displays whatever this returns.

### `GET /api/lounge/access` — session

`{ allowed: boolean, role, reason? }`. Distinguishes `Authentication required` from
`Invite-only VIP access required` so the lounge can render the right gate instead of a generic 403.

### `GET /api/admin/overview` — session + admin

Aggregated counters for the console: users, roles, presence, activity. `canAccessAdmin()` guards it.

### `POST | DELETE /api/admin/roles` — session + admin

Body: `{ email | uid, role }`. Refuses to demote or remove `PRIMARY_ADMIN_EMAIL`, which keeps the
instance from being locked out of its own console.

---

## OAuth

| Route | Purpose |
|---|---|
| `GET /api/oauth/spotify/url` | Returns `{ url, state }`; state is single-use |
| `GET /api/oauth/spotify/callback?code=&state=&error=` | Exchanges the code, returns an HTML page that `postMessage`s the result to the opener and closes |
| `GET /api/oauth/youtube/url` | Same, for Google |
| `GET /api/oauth/youtube/callback` | Same exchange, with `access_type=offline` |

The callback pages contain no secrets: they are a thin bridge that hands a token to the app window and
closes itself.

---

## Utilities

| Route | Method | Purpose |
|---|---|---|
| `POST /api/feedback` | POST | `POST /api/feedback` validates the submission (`validateFeedbackPayload`), escapes HTML (`escapeHtml`) and sends mail via SMTP, Gmail app password or Resend — whichever is configured. Recipient identity stays server-side |
| `GET /api/creator-avatar` | GET | Resolves the maintainer's GitHub avatar (cached) for the About card |
| `GET /api/github-release` | GET | Latest release plus resolved download targets; `?profile=1&user=<handle>` switches it to the maintainer-profile payload |
| `GET /api/github-release/download?target=` | GET | Serves `public/releases/<default file>` when the repo ships one, otherwise `302`s to the matching GitHub release asset, otherwise to the canonical `releases/latest/download` URL. `400` on an unknown target |

---

## Conventions for new routes

```ts
export async function GET(req: NextRequest) {
  const value = (req.nextUrl.searchParams.get('x') || '').trim();
  if (!value) return NextResponse.json({ ok: false, error: '…' }, { status: 400 });

  try {
    const data = await somethingFromLib(value);
    return NextResponse.json({ ok: true, ...data });
  } catch {
    return NextResponse.json({ ok: false, error: 'Upstream failed' }, { status: 502 });
  }
}
```

Rules:

1. **Validate, then delegate.** Parsing belongs in the handler; decisions belong in `lib/`.
2. **Never `throw` past the handler.** The client parses JSON unconditionally, so an HTML error page is
   a crash.
3. **Never return a raw upstream URL** that has not passed `sanitizeAddonUrl()` or the proxy allow-list.
4. **Cache deliberately.** In-process memoisation is fine for catalogue reads; anything user-specific
   must not be cached.
5. **Document it here** — this page is the contract for the client.
