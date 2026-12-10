# Troubleshooting

Symptom → likely cause → fix. Ordered by how often it comes up.

## Playback

### A track plays for 30 seconds and stops

**Cause:** a preview clip reached the player. The resolver is supposed to reject anything under 65
seconds, so this means either a source returned a full URL that is secretly truncated, or a cached
candidate from an older build is still in memory.

**Fix:** hard-reload (the candidate cache lives in memory with a 15-minute TTL), then check
`/api/full-audio` for that track: `durationSec` under 65 with `verifiedFull: true` is a resolver bug,
not a player bug. Report the source label shown in the deck.

### Skipping quickly plays two songs at once

**Cause:** in theory impossible — `enforceSingleActiveEngine()` pauses every other engine and every
async continuation compares its `loadSeq`. A second engine with a stale sequence is the one way it
returns.

**Fix:** verify the component instantiating `KovaAudioEngine` disposes it on unmount. Two live engines
is a lifecycle bug, so the registry only protects against the symptom.

### The play button does nothing on mobile Safari

**Cause:** the `HTMLAudioElement` was created outside a user gesture, so it is locked; resolution is
async, and by the time audio is ready the gesture is gone.

**Fix:** `prepareForUserGesture()` exists exactly for this — it must be called synchronously in the
click handler, *before* any `await`. If a new call site awaits first, the lock is lost.

### Playback stops when the tab is backgrounded

**Cause:** background features disabled, or the browser suspended the media element.

**Fix:** Settings → **Background running** must be on. `KovaBackgroundDaemon` then holds the keep-alive
element and the wake lock. On iOS, backgrounding a tab is expected to stop page audio — the app is
meant to be installed as a PWA for that case.

### The spectrum meter is frozen

Three legitimate reasons, one bug:

1. **Power saving** or `visualizers: false` — a single static frame is drawn on purpose.
2. **Background tab** — the frame governor stops scheduling.
3. **YouTube mode** — bars come from a BPM model that needs `track.bpm`; a missing bpm falls back to 114,
   which still moves, just not in time.

If none apply, the canvas is not registered with `startFrameLoop` or its element scrolled out of view
with a stale observer.

### A track plays the wrong version (remix, live, cover)

**Fix:** open `TrackSourceSwitcher` on the track and pick `next_match` — it walks the verified
candidate list without a new network round trip. A permanent improvement belongs in
`lib/track-matcher.ts` (token weighting, duration tolerance), with a test.

---

## Interface

### A skin leaves one card looking wrong

**Cause:** that component uses a literal colour, a raw `shadow-*`, or a `backdrop-blur` outside the
selectors in `app/skins.css`.

**Fix:** move it onto a `--kova-*` token. If it genuinely needs a per-skin exception, add the rule with
the **full** selector `html[data-kova-skin='<id>'] …` — the shared non-Xeno block is more specific
than a bare attribute selector and will otherwise win.

### Switching to Spotify turned the app dark and kept it dark

This is by design: Spotify, YouTube Music and TIDAL only exist in dark mode, so they pin it and the
theme toggle is disabled with a "Locked to dark" label.

What must **not** happen is the preference being overwritten. `applySkin()` never writes
`kova_theme_v2`; going back to Xeno restores the saved choice. If a saved preference has been
clobbered, the cause is a new call site writing the theme while `skinForcedMode` is set.

### Reload flashes the wrong theme or skin

**Cause:** the value is applied in an effect instead of a pre-paint script, or a script was reordered.
Order is fixed: **perf → theme → skin** (`app/layout.tsx`). The skin script must be last so a
forced-mode skin wins.

### The pixel wordmark is missing

Expected under any non-Xeno skin: `.kova-hero-pixel` is hidden and `.kova-skin-heading` renders a text
greeting instead. Under Xeno it means the font failed to load — `Silkscreen` is intentionally not
preloaded, so it swaps in a moment later.

### Everything looks blurry and the fans spin up

`backdrop-filter` is the culprit. Settings → Performance & Power → **Power saving** removes all of it.
On a machine that reports `deviceMemory ≤ 4` the tier should be `low` and do this automatically unless
the user chose "Full effects".

---

## Library and sync

### Signing in did not bring my library back

1. Check `subscribeUserTracks` fired at least once — an empty first snapshot is intentionally ignored,
   so an empty cloud library looks identical to "not loaded".
2. Check the Firestore rules: `firestore.rules` must allow the user's own `users/{uid}` subtree.
3. Open **Cloud sync** in Settings: it shows connection state and last sync time.

### A deleted playlist came back

**Cause:** deletion was local-only. Removing an item from the array is not a delete — the next cloud
snapshot re-adds it.

**Fix:** call the explicit delete (`deleteDoc` via `deleteTrackFromCloud`, or the playlist equivalent).

### Offline playback says "not in your vault"

Only tracks explicitly saved offline are stored; the vault is not a stream cache. Blobs under 200 kB are
deliberately discarded, so a preview can never masquerade as the real track.

### Storage keeps growing

`computeStorageStats()` in `lib/audio-utils.ts` powers the stats in Listening Insights. Removing
offline tracks in the library frees the blobs; clearing site data frees everything including settings.

---

## Build and environment

### `npm run build` passes locally, the Android job fails

The mobile build sets `KOVA_MOBILE_EXPORT=1`: static export, no route handlers, `trailingSlash: true`.
Anything importing `next/server` on a client path, or reading `process.env` at runtime, breaks there.

### API calls 404 in the Android APK

Static export has no server. `NEXT_PUBLIC_KOVA_API_ORIGIN` must point at a deployed instance, and every
fetch must go through `resolveApiUrl()` from `lib/api-url.ts`.

### `audio-proxy` returns 403

The host is not on the allow-list, or it resolved to a private address. Both are intentional. Add the
host explicitly in `app/api/audio-proxy/route.ts` — never widen the rule to a wildcard.

### OAuth popup closes but nothing connects

The callback page posts a message to `window.opener`. If the app was opened with `noopener`, or the
popup was blocked and the flow continued in the same tab, there is no opener. Check
`kova_spotify_state` matches, then retry from the connect button in **Cloud sync**.

---

## Reporting a bug

Include:

1. What you clicked, in order, starting from a reload.
2. The source label shown in the deck at the moment of failure.
3. Whether the tier is `low` (`document.documentElement.dataset.kovaPerf`) and the power preset.
4. The failing `/api/*` response body — it is JSON and designed to be pasted into an issue.
