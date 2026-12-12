# Architecture & Playback Engine

## 1. Official-Vocal Multi-Source Audio Resolution

KOVA resolves full-length audio streams in `/api/full-audio` using a prioritized source order configured in `lib/sources-config.ts`:

1. `jiosaavn`
2. `saavn_mirror`
3. `invidious`
4. `piped`
5. `audius` (demoted below official mirrors and filtered strictly by artist + vocal heuristics)
6. `jamendo`
7. `youtube_music` (always-on fallback)

### Rejecting Beats-Only & Non-Vocal Uploads (`lib/track-matcher.ts`)
- Candidate titles and uploader channels are scored against the requested title, artist, and duration.
- Uploads tagged with `instrumental`, `karaoke`, `type beat`, `beats only`, `beat only`, `backing track`, `off vocal`, `no vocals`, `without vocals`, `bgm`, `lofi`, or `cover` are rejected unless the requested track title itself explicitly includes that term (so legitimate songs such as *"Beat It"* pass cleanly).
- Every `/api/full-audio` request enforces a **9.5-second `AbortController` timeout** so next-track transitions never hang indefinitely.

---

## 2. Transport Sync & Mid-Song Stall Recovery (`lib/playback-sync.ts`, `lib/audio-engine.ts`)

- **Play/Pause Button Sync**: `resolvePlayButtonVisualState()` ensures the loading spinner is immediately cleared whenever playback is actively advancing (`currentTime` progressing), keeping desktop, mobile bar, and expanded sheet controls 100% synchronized.
- **Silent-Stall Detection**: `shouldTriggerMidStreamRecovery()` monitors active audio clocks and detects silent stalls even when a browser fails to fire DOM `stalled` or `waiting` events.
- **In-Place Recovery**: `buildInPlaceResumeUrl()` appends a reconnect nonce (`_retry=N`) to reconnect at the exact playback timestamp before requesting a fresh upstream CDN URL if needed.

---

## 3. Background Playback Daemon (`lib/background-daemon.ts`, `electron/main.cjs`)

To keep full songs and queue transitions playing seamlessly when minimizing or closing the window:
- **2-Second Silent PCM WAV Anchor**: `buildSilentKeepAliveWavBytes()` generates a valid 8kHz mono PCM WAV Blob that holds OS Media Session audio focus across track switches.
- **Unthrottled Blob Web Worker Heartbeat**: A dedicated inline Web Worker emits 1-second heartbeats while tabs are hidden so background timers and track transitions never freeze.
- **Unlocked `<audio>` Preservation**: Active `<audio>` elements stay unlocked across consecutive tracks while background mode is active.
- **Electron Desktop Continuity**: `electron/main.cjs` configures Chromium background audio flags, acquires `powerSaveBlocker`, and hides to tray/background when closing while audio is playing.

---

## 4. Synced LRC Lyrics (`/api/lyrics`, `components/LyricsDrawer.tsx`)

- `/api/lyrics` queries LRCLIB and Lyrics.ovh in parallel with a 20-minute positive cache, 60-second negative cache, and `refresh=1` cache bypass.
- `KovaApp.tsx` tracks a monotonically increasing request token per track to prevent race conditions, auto-retries transient failures, and exposes a **Retry Sync** button in the Lyrics drawer.

---

## 5. Amplitude-Locked Hero Wave & Studio Cats (`lib/audio-wave.ts`, `components/HomeHeroCard.tsx`)

- `buildClockSyncedWaveFrame()` and `KovaAudioEngine.getAudioWaveFrame()` return strictly zero-amplitude flat bands and waveforms whenever playback is paused or silent.
- `HeroSquareWaveCanvas` and `HeroStudioCat` (both Main White Cat and Companion Kitten) animate exclusively from live audio amplitude, bass, mid, treble, and beat energy — never oscillating autonomously while idle.
