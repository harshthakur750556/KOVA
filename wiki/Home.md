# KOVA Wiki

Welcome to the official **KOVA — Studio Music Player** documentation wiki.

## Pages

- **[Architecture & Playback Engine](./Architecture.md)** — Multi-source official-vocal audio pipeline, Play/Pause sync invariants, mid-song silent-stall recovery, synced LRC lyrics, background daemon (Web, PWA, Electron, Android), and amplitude-locked Hero visualizers.
- **[Admin Console & Live Vercel Analytics Pro](./Admin-and-Analytics.md)** — Creator RBAC security model, `@vercel/analytics` real-time telemetry bridge, Core Web Vitals P75 tracking, interactive graphs, and optional Vercel API integration.
- **[Chosen Ones Shared Space & Online Member Finder](./Chosen-Ones-and-Presence.md)** — Exclusive Settings-only Shared Space for the Creator and Chosen Ones, real-time Listen Along, non-PII Online Member Directory, and Firestore security rules.

## Quick Summary of Recent Milestones

1. **Zero-Desync Transport Controls**: The center Play/Pause button never shows a loading spinner over active advancing audio (`lib/playback-sync.ts`).
2. **Reliable Lyrics Sync**: Parallel LRCLIB + Lyrics.ovh lookup with stale-request guards, timeout protection, automatic retry, and manual Retry Sync.
3. **Always-On Background Daemon**: Synthesized 2-second 8kHz silent PCM WAV keep-alive, Blob Web Worker heartbeat, preserved unlocked `<audio>` element across track transitions, and Electron `powerSaveBlocker` + close-to-background support.
4. **Mid-Song Silent Stall Auto-Recovery**: Detects stalled audio clocks and performs an in-place cache-busted reconnect at the exact timestamp before falling back to a fresh stream resolution.
5. **Official-Vocal Track Matching**: Rejects beats-only, instrumental, type-beat, backing-track, karaoke, off-vocal, and BGM uploads while prioritizing official audio sources.
6. **Complete Analytics Reset**: Paginated Firestore deletion of all `listeningEvents` plus a re-upload race guard and `localStorage` wipe.
7. **Live Real-Time Vercel Analytics Pro (`/admin`)**: Full Pro dashboard powered by `@vercel/analytics` and real-time Firestore telemetry.
8. **Chosen Ones Shared Space & Online Member Finder**: Standalone `/lounge` removed completely; exclusive shared presence & stats now live securely inside Settings for the Creator and Chosen Ones alongside a searchable Online Member Finder.
9. **Music-Locked Hero Wave & Studio Cats**: Both the Hero square music wave and Studio Cats animate strictly from real audio amplitude/beats and remain completely still when paused.
