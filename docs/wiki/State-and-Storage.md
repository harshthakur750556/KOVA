# State and Storage

KOVA keeps three kinds of state in three different places. Getting this wrong is how apps lose a
queue on reload or resurrect a deleted playlist, so the rules are explicit.

| Kind | Lives in | Survives | Example |
|---|---|---|---|
| **Ephemeral UI** | React state in `KovaApp` | Until reload | open drawer, active tab, hover |
| **Device state** | `localStorage` / IndexedDB | Reload, offline, forever | queue, likes, skins, vault blobs |
| **Account state** | Firestore | Every device the user signs in on | playlists, library, listening events |

## Ownership inside `KovaApp`

The shell is the only component allowed to write durable state. Everything else receives props and
callbacks. Grouped by the concern it serves:

| Group | State | Persisted as |
|---|---|---|
| Navigation | `activeNav`, `selectedArtist`, `selectedAlbum`, `selectedPlaylist`, `searchQuery` | — (intentional: a reload returns you home) |
| Library | `tracks`, `playlists`, `likedTrackIds`, `listeningEvents`, `offlineTrackIds` | `kova_platinum_tracks_v2`, `kova_platinum_playlists_v2`, `kova_listening_events_v1`, IndexedDB |
| Playback | `queue`, `queueIndex`, `currentTrack`, `isPlaying`, `currentTime`, `durationSec`, `shuffle`, `repeat`, `volume` | `kova_last_playback_v1` |
| Sources | `sourcesState`, `activeSourceLabel`, `switchingSource` | `kova_audio_sources_v1` |
| Sound | `qualityMode`, `spatialAudio`, `headphoneProfile`, `crossfadeSec`, `autoMix`, `eqEnabled`, `eqBands` | `kova_quality_v2` + inline in playback state |
| Lyrics | `lyricLines`, `lyricRawLrc`, `lyricSourceLabel`, `lyricsLoading` | derived from the track, re-fetched |
| Discovery | `discoverTracks`, `discoverArtists`, `discoverAlbums`, `discoverRankings`, `homeHub` | `kova_discover_cache_v1`, `kova_home_hub_v2` |
| Presentation | theme, mood, season, skin, perf settings | `kova_theme_v2`, `kova_skin_v1`, `kova_perf_settings_v1` |
| Identity | `user`, `userRole`, `cloudStatus`, `syncing` | Firestore + `auth` session |

### Why the ticker lives outside React

`currentTime` is written by the engine, not by React. The ticker used to push three `setState` calls
every 260 ms, re-rendering a 4.5k-line tree four times a second forever. Now:

- the clock updates **once per second**, and only when the visible time string changes;
- spectrum arrays only update when a mounted visualiser asks for them;
- nothing ticks while `document.hidden` is true.

Any new timer added to the shell must follow the same rules — see [Performance](Performance.md).

## Storage keys

Every key is versioned; bump the suffix rather than migrating in place.

| Key | Shape | Written by | Notes |
|---|---|---|---|
| `kova_theme_v2` | `'light' \| 'dark'` | theme toggle | Read by the pre-paint theme script |
| `kova_skin_v1` | `SkinId` | `lib/ui-skins.ts` | Read by the skin pre-paint script; a fixed-mode skin overrides the theme at render time **without** writing it |
| `kova_perf_settings_v1` | `PerfSettings` | `PerfProvider` | `{ preset, flags }`; read by `PERF_BOOTSTRAP_SCRIPT` |
| `kova_audio_sources_v1` | `AudioSourcesState` | `AudioSourcesPanel` | Enabled sources, order, addon servers |
| `kova_quality_v2` | `QualityMode` | shell (`STORAGE_QUALITY_KEY`) | original / lossless_16 / high_320 / data_saver |
| `kova_last_playback_v1` | `PersistedPlaybackState` | shell | Restores track + position + queue, paused, on boot |
| `kova_platinum_tracks_v2` | `Track[]` | shell | The whole local library, likes included |
| `kova_platinum_playlists_v2` | `Playlist[]` | shell | Local playlists |
| `kova_listening_events_v1` | `ListeningEvent[]` | shell | Capped history used for insights |
| `kova_home_hub_v2` | `HomeMusicHub` | shell | Home shelves cache |
| `kova_discover_cache_v1` | `{ tracks, artists, albums }` | shell | Discover feed cache |
| `kova.analytics.sessionId` | `string` | `getOrCreateClientSessionId()` | Groups activity events into a session |
| `kova_spotify_token` / `kova_spotify_state` | `string` | OAuth callback | Short-lived; cleared on sign-out |
| `kova_youtube_token` / `kova_youtube_state` | `string` | OAuth callback | Same |
| `kova_bg_running_v1` | `'1' \| '0'` | settings | Background playback toggle |
| `kova.lounge.nowPlaying` | JSON | lounge | Ephemeral presence payload |

### IndexedDB

Database `kova-vault`, store `audio`, keyed by track id:

| Function | Behaviour |
|---|---|
| `saveOfflineAudioBlob(id, blob)` | Stores the full audio bytes |
| `getOfflineAudioBlob(id)` | Returns the blob or `undefined` |
| `removeOfflineAudioBlob(id)` | Frees space |
| `listOfflineTrackIds()` | Drives the "offline" badge and storage stats |

Blobs are only accepted above 200 kB, which is what stops a preview from being cached as the real
track. `renderProceduralWavBlob()` can synthesise audio for seeded catalogue entries so the app is
never silent on a fresh install.

## Merge rules between local and cloud

When a signed-in user's Firestore listeners fire, the shell merges rather than replaces:

1. **Tracks** — merge by `id` into a `Map`, cloud fields shallow-override local ones, local-only rows
   survive. An empty cloud snapshot is ignored so a slow first read cannot wipe the device.
2. **Playlists** — same merge, keyed by id. Deletions are explicit calls
   (`deleteTrackFromCloud` / Firestore `deleteDoc`), never inferred from an absent row.
3. **Listening events** — append-only by timestamp; capped locally, full history in the cloud.
4. **Settings** — device-scoped on purpose. Theme, skin and sound choices do **not** sync; the cloud
   profile stores `theme` and `qualityMode` only as a first-run default for a new device.

## Pre-paint writes

Three values must be correct *before* React hydrates, or the user sees a flash:

| Script | Reads | Writes | Order |
|---|---|---|---|
| `PERF_BOOTSTRAP_SCRIPT` | `kova_perf_settings_v1` + device probe | `data-kova-perf`, `data-kova-motion/blur/bgfx/vis/shadow/fps` | 1 |
| theme | `kova_theme_v2` | `.dark` on `<html>` | 2 |
| `SKIN_BOOTSTRAP_SCRIPT` | `kova_skin_v1` | `data-kova-skin`, forced `.dark` | 3 |

The skin script runs last on purpose: a skin that only exists in dark mode must win over a saved light
preference. `SkinProvider` then reports `forcedMode` so the UI can disable the theme toggle instead of
silently ignoring it — and, critically, the *stored* preference is left untouched for when the user
returns to Xeno.

## Persisting a new value — checklist

1. Add the type to `lib/types.ts` if it is domain data.
2. Add a `STORAGE_KEY` constant next to the module that owns the meaning.
3. Write through a `useEffect` gated on `hydrated` so the first render cannot overwrite storage with
   defaults.
4. If it affects appearance, add it to the pre-paint script instead of an effect.
5. If it should sync, add a Firestore field **and** handle the merge case in the subscriber.
6. Add a test if the value has any parsing or clamping logic.
