# Audio Pipeline

How a `Track` becomes sound, what happens when it fails, and every rule that keeps KOVA from playing
a 30-second preview.

The whole pipeline lives in [`lib/audio-engine.ts`](../../lib/audio-engine.ts) (class
`KovaAudioEngine`) with the network half in
[`lib/music-backend.ts`](../../lib/music-backend.ts) and the server edge in
`app/api/audio-resolve`, `app/api/full-audio`, `app/api/audio-proxy`.

## The chain

```mermaid
flowchart TD
  A["loadTrack(track)"] --> B{localObjectUrl?}
  B -- yes --> L["Local master file<br/>direct Web Audio"]
  B -- no --> C{offline?}
  C -- "yes + vault hit > 200 kB" --> V["Offline Vault<br/>blob URL"]
  C -- "no / miss" --> D{Prefetched within 15 min?}
  D -- yes --> E["Use cached candidates"]
  D -- no --> F["/api/full-audio?title&artist&sources<br/>strict pass"]
  F --> G{any candidate?}
  G -- no --> H["Retry with broad=true"]
  G -- yes --> I{"directAudio[]?"}
  H --> I
  I -- yes --> J["HTMLAudioElement via /api/audio-proxy"]
  I -- no --> K{"videoIds[]?"}
  K -- yes --> Y["YouTube IFrame player"]
  K -- no --> X["handleFullSongUnavailable()"]
  J -. on error / ended early .-> K
  Y -. all candidates exhausted .-> X
```

### Step detail

1. **Local file.** A user-uploaded master (`track.localObjectUrl`) skips the network entirely and plays
   through the EQ chain — the only path with true DSP.
2. **Offline vault.** When `navigator.onLine` is false, the vault is checked first. Blobs smaller than
   200 kB are ignored: that threshold rejects the truncated previews some providers returned.
3. **Prefetch cache.** `prefetchedAudio` maps `trackId::sources` → candidates with a **15-minute TTL**.
   `prefetchTrack()` warms the *next* track in the queue so pressing skip is instant.
4. **Resolution.** `fetchFullAudioFromApi()` calls `/api/full-audio` with the enabled sources serialised
   by `serializeSourcesQueryParams()`. If both lists come back empty, it retries once with `broad=true`
   (looser matching, more providers) before giving up.
5. **Direct audio first.** `directAudio[]` entries carry `url`, `sourceLabel` and often a duration. They
   are played through `HTMLAudioElement`, routed via `/api/audio-proxy` to sidestep CORS and hotlinks.
6. **YouTube Music second.** `videoIds[]` are only emitted by the server when duration ≥ 65 s and the
   match score passes `track-matcher.ts`. The IFrame player cycles through them in order.
7. **Honest failure.** If nothing remains, `handleFullSongUnavailable()` raises `onPlaybackError` and
   the UI shows "full song unavailable" rather than a 30-second clip pretending to be the track.

## Concurrency invariants

These are the rules that stop the classic bugs (wrong song after skipping, two songs at once):

| Guard | Purpose |
|---|---|
| `loadSeq` | Incremented per `loadTrack`; every async continuation compares its captured `seq` and bails if stale |
| `activeAttemptId` | Distinguishes retries of the *same* track from a new track |
| `activeEngineRegistry` | `enforceSingleActiveEngine()` pauses every other live engine before playback starts |
| `pendingSeekSec` | A seek issued before the media is ready is applied on `loadedmetadata`, never lost |
| watchdogs | `ytWatchdogTimer` / `htmlWatchdogTimer` fire if a load never produces a `playing` event |
| `ytIgnoreEndUntilMs` | Suppresses the spurious `ENDED` that YouTube emits right after a load, which used to skip tracks instantly |

## `/api/audio-proxy` rules

The proxy is deliberately narrow. It exists so the browser can play bytes from hosts that set
`Access-Control-Allow-Origin` to the wrong origin, not as an open relay.

- **Allow-list** — exact hosts (`p.scdn.co`, `audio-ssl.itunes.apple.com`,
  `video-ssl.itunes.apple.com`, `discoveryprovider.audius.co`, `api.audius.co`) plus suffix rules for
  `*.dzcdn.net`, `*.saavncdn.com`, `*.saavncdn.net`, `*.audius.co`, `*.audius.org`.
- **SSRF guard** — `localhost`, `127.0.0.1`, `0.0.0.0`, `::1`, `*.local`, `*.internal`, `10/8`,
  `192.168/16`, `169.254/16`, `172.16/12`, `fc00::/7` and `fd00::/8` are rejected before any fetch.
- **Range support** — `Range` and `If-Range` are forwarded and `206`, `Content-Range`, `ETag` are passed
  back, so seeking works on large FLAC files and a resumed request can be validated instead of
  re-downloaded.
- **No credentials** — the proxy never attaches cookies or auth headers to the upstream request.
- **Connect-only timeout** — the 12 s abort covers connection setup and is cleared as soon as response
  headers arrive. It never aborts the body: an earlier 25 s whole-request timer cut long tracks
  mid-stream, which looked like a random skip.
- **No buffering** — `X-Accel-Buffering: no` plus `runtime = 'nodejs'` and `dynamic = 'force-dynamic'`
  keep the response streaming through a proxy instead of being collected first.

## Playback modes

`ActivePlaybackMode` is reported to the UI so the transport deck can label the active path:

| Mode | Meaning |
|---|---|
| `idle` | Nothing loaded, or resolution in flight |
| `webaudio_stream` | Any `HTMLAudioElement` path — direct, proxied, local file or vault blob |
| `youtube_full` | The YouTube IFrame player owns audio |

`getActiveSourceLabel()` surfaces a human string ("YouTube Music Full", "Offline Vault", "Local Master
File") in the deck and in `TrackSourceSwitcher`.

## Manual source switching

`switchTrackSource(target)` accepts either a specific `AudioSourceId` or `'next_match'`.

- Specific source → asks `/api/full-audio` with only that source enabled.
- `next_match` → advances `directCandidateIdx`, falling through to `ytCandidateIdx`. This is the "that
  was the wrong version, try another" button, and it is instant when the candidate list is cached.

## DSP and metering

```
source → MediaElementSource → [sub → low → mid → presence → air] → destination
                                        ↓
                                   AnalyserNode ──→ getAudioWaveFrame(barCount) ──→ getSpectrumLevels()
                                                          ↑
                                             12 ms shared frame cache
```

- **EQ** — five `BiquadFilterNode`s, gains from `EqBands` (−12…+12 dB). Disabling the EQ bypasses the
  chain rather than flattening it, so a disabled EQ costs no CPU.
- **Headphone profiles** — `HEADPHONE_PROFILE_EQ` provides starting gains for `flat`, `planar`,
  `open_back`, `iem`, `club_bass`, `vocal`.
- **Spectrum** — one call to `getAudioWaveFrame(barCount)` returns an `AudioWaveFrame`
  (`lib/audio-wave.ts`): `bands`, `waveform`, `amplitude`, `peak`, `bass/mid/treble`, `phase`. Three
  things make that cheap enough to drive every visualiser:
  - the frame is cached for **12 ms**, so the hero card, transport deck and player sheet all read the
    same object instead of each computing its own;
  - `freqBins` and `timeDomainBins` are reused arrays, filled by the analyser, never reallocated;
  - the deterministic path (`buildClockSyncedWaveFrame`) is clock-locked to `songTimeSec`, so a cached
    frame is still phase-correct for every consumer.

  Data comes from the real `AnalyserNode` when a Web Audio graph exists, and from a **BPM-synced
  kinetic model** (kick / snare / hi-hat envelopes from `track.bpm`) for the YouTube path where the
  opaque iframe cannot be tapped. The model is what makes the bars still land on the beat.
  `getSpectrumLevels()` is now a thin alias that returns `frame.bands`.
- **Crossfade** — `fadeOutAndPause(ms)` ramps gain to zero over the tail of a track before the next
  `loadTrack` starts.

The graph only exists for `webaudio_stream` playback. The YouTube player is opaque — no analyser, no EQ
— and that is why the visualisers fall back to the model above in `youtube_full`.

## Quality tiers

`QualityMode` is sent to the resolver so it can prefer, in order:

| Mode | Preference |
|---|---|
| `original` | Whatever the source serves; highest bitrate wins |
| `lossless_16` | FLAC/ALAC/16-bit paths first |
| `high_320` | 320 kbps encodes |
| `data_saver` | Lowest bitrate that still exceeds the 65 s threshold |

## Background and lock screen

`KovaBackgroundDaemon` keeps playback alive when the tab is backgrounded:

1. Requests a `Screen Wake Lock` on mobile where permitted.
2. Holds a silent looping `HTMLAudioElement` so the browser keeps the audio session alive.
3. Mirrors metadata to `Media Session` — title, artist, artwork, position state, and handlers for
   `play`, `pause`, `previoustrack`, `nexttrack`, `seekto`.
4. Posts playback state to the service worker so the PWA can show a notification and the OS can treat
   KOVA as a media app.

## Failure UX, not silence

| Failure | What the user sees |
|---|---|
| Source returns preview | Never surfaced; candidate discarded before playback |
| Direct URL 403/404 | Silent advance to the next direct candidate, then to YouTube |
| YouTube candidate fails | Advance to the next id; label updates as it goes |
| Everything fails | Error toast + `TrackSourceSwitcher` highlighted so the user can pick another source |
| Offline and not cached | Explicit "not in your offline vault" state, not a spinner |
