# Data Model

All shared types live in one file: [`lib/types.ts`](../../lib/types.ts). It is the contract
between the audio engine, the backend adapters and the UI — if a shape changes, it changes there first.

```mermaid
erDiagram
  TRACK ||--o{ PLAYLIST : "trackIds"
  TRACK }o--|| ARTISTPROFILE : "artist name"
  TRACK ||--o{ LISTENINGEVENT : "playback"
  ALBUMSUMMARY ||--o{ TRACK : "tracks"
  QUEUESOURCEINFO ||--o{ TRACK : "context"
  TRACK {
    string id PK
    string title
    string artist
    string album
    int durationSec
    string codec
    string source
    string streamUrl
  }
  PLAYLIST {
    string id PK
    string name
    string[] trackIds
    string updatedAt
    bool autoSync
  }
```

## `Track` — the central record

Every source is normalised into this shape at the edge (`lib/music-backend.ts`), so nothing downstream
needs to know whether a song came from Spotify or JioSaavn.

| Field | Type | Notes |
|---|---|---|
| `id` | `string` | Stable per source; used as the storage key everywhere |
| `title` `artist` `album` | `string` | Display values, already cleaned of "Official Video" noise |
| `year` `durationSec` | `number` | Seconds, not milliseconds |
| `codec` | `AudioCodec` | `FLAC \| ALAC \| WAV \| AIFF \| DSD64 \| DSD128 \| MP3 \| AAC \| OPUS` |
| `bitDepth` `sampleRateKhz` `bitrateKbps` | `number` | Used for the hi-res badge and quality mode |
| `fileSizeBytes` | `number` | Estimated when unknown |
| `coverUrl` | `string` | Prefers a 512 px WebP; falls back to a procedural gradient |
| `source` | `TrackSource` | `backend \| vault \| local \| spotify \| youtube \| external` |
| `streamUrl` | `string?` | Direct URL when one is already known |
| `directFullAudioUrl` | `string?` | Verified full-length URL from resolution |
| `youtubeVideoId(s)` / `youtubeAudioIds` | `string?`/`string[]?` | IFrame fallbacks |
| `videoStreamUrl` `videoThumbnailUrl` | `string?` | Video mode |
| `genre` `bpm` `explicit` | optional | `bpm` drives the synthetic spectrum model |
| `synthPreset` | `SynthPreset` | Visual identity: `solstice \| chrome \| velvet \| mineral \| meridian \| tape` |
| `liked` `offlineCached` | `boolean?` | Mirrors vault / library state |
| `localObjectUrl` | `string?` | Uploaded master file, revocable |
| `addedAt` | ISO string | Sort key for "recently added" |
| `lrcText` | `string?` | Raw lyrics when already fetched |
| `matchVersion` | `number?` | Bumped when a better match replaces the stream |

### Invariants

- `durationSec` must be the **real** duration. Anything under 65 s coming from a resolver is treated as
  a preview and discarded — this is enforced in the engine, not the UI.
- `id` is unique per track within a source; the dedupe key used by the queue is
  `getTrackDedupeKey()` (normalised title + primary artist), because the same song arriving from two
  providers must not queue twice.
- `localObjectUrl` is revocable and must be released in a cleanup path, or the browser leaks the blob.

## `Playlist`

Local playlists and cloud playlists are the same type; `autoSync` marks an imported external list that
`/api/playlists/sync` refreshes.

```ts
interface Playlist {
  id: string;
  name: string;
  description?: string;
  coverUrl?: string;
  trackIds: string[];        // ordered, may contain ids not yet in the library
  createdAt: string;
  updatedAt: string;
  sourceProvider?: 'spotify' | 'youtube' | 'apple_music' | 'tidal' | 'soundcloud' | 'm3u';
  externalUrl?: string;
  autoSync?: boolean;
  lastSyncedAt?: string;
  aiPrompt?: string;         // provenance for generated lists
  isDefaultSet?: boolean;    // the built-in starter set
}
```

`trackIds` can reference tracks that are not in the library yet — the UI hydrates what it can and
shows a count for the rest. That is deliberate: importing a 400-track playlist should not block on
resolving 400 songs.

## `AudioSourcesState`

Persisted under `kova_audio_sources_v1` and sent to the resolver on every request.

```ts
interface AudioSourcesState {
  sources: AudioSourceConfig[];   // ordered; order === priority
  addons: AudioAddonServer[];     // user-supplied servers, same contract
}

interface AudioSourceConfig {
  id: AudioSourceId;   // jiosaavn | saavn_mirror | audius | invidious | piped | jamendo | youtube_music
  name: string;
  subtitle: string;
  badge: string;
  enabled: boolean;
  alwaysOn?: boolean;  // youtube_music cannot be disabled: it is the last resort
  warning?: string;
}
```

`buildPreferredSourceOrder()` turns this into the array the engine walks, and
`serializeSourcesQueryParams()` flattens it into `?sources=a,b,c` for the API.

## Playback state

`PersistedPlaybackState` is what `kova_last_playback_v1` holds so a reload resumes where you were:

```ts
interface PersistedPlaybackState {
  track: Track;
  currentTime: number;
  durationSec: number;
  queue: Track[];
  queueSource: QueueSourceInfo;
  shuffle: boolean;
  repeat: 'off' | 'all' | 'one';
  volume: number;
  savedAt: string;        // used to expire stale restores
}
```

`queueSource` explains *why* the queue exists — `playlist`, `album`, `artist`, `endless_mix`, `remix`,
`general`, `autoplay` — which is what lets the deck say "Playing from: Liked Songs" and lets the
endless mix know when to fetch more.

## Supporting records

| Type | Purpose |
|---|---|
| `ArtistProfile` | Artist card: image, genre, fan count, source, top tracks |
| `ArtistPageData` | Everything the artist view needs in one payload, with `syncedAt` |
| `LiveAlbumCard` | Album card before tracks are loaded |
| `AlbumSummary` | Grouped album with totals and `isHiRes` |
| `DiscoverGenreTab` | Genre chip in Discover |
| `RankedArtistEntry` | Chart row: rank, year, artist, top songs |
| `ListeningEvent` | One playback record: what, how long, at what quality |
| `ConnectedAccount` | OAuth link state per provider |
| `GitHubReleaseInfo` / `GitHubReleaseTarget` | Download panel: tag, assets, sizes, counts |
| `EqBands` | `{ sub, low, mid, presence, air }`, each −12…+12 |
| `LyricLine` | `{ timeSec, text }` after LRC parsing |
| `QueueSourceInfo` | Context label for the queue |

## Enumerations worth memorising

| Type | Values |
|---|---|
| `NavSection` | home, discover, insights, albums, songs, playlists, artist, harvest, sync, platforms, settings, creator |
| `ThemeMode` | dark, light |
| `MoodThemeId` | studio, chill, focus, energetic, melancholy, euphoria |
| `SeasonId` | winter, spring, summer, autumn |
| `SeasonMode` | auto, any `SeasonId`, none |
| `QualityMode` | original, lossless_16, high_320, data_saver |
| `HeadphoneProfile` | flat, planar, open_back, iem, club_bass, vocal |
| `SleepTimerMode` | off, 15, 30, 45, 60, track_end |
| `RightDockTab` | now_playing, lyrics, queue |
| `VideoQuality` | auto, hd1080, hd720, large, medium, small, off |

## Normalisation rules

Applied at the boundary, once:

1. **Titles** — strip `(Official Video)`, `[Lyrics]`, `feat.` noise via
   `cleanTrackTitleForSearch()`, because the string is also the search key.
2. **Artists** — `extractPrimaryArtist()` keeps the first billed artist; collaborating artists move
   into the artist string but not the key.
3. **Durations** — `parseDurationLabel()` converts `3:45` / `1:02:11` / `225` into seconds.
4. **Text keys** — `normalizeTextKey()` lowercases, strips diacritics and punctuation; it is the basis
   of every dedupe and match score.
5. **Covers** — prefer ≥300 px, otherwise a deterministic gradient keyed on the track id.
