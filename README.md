# KOVA — Studio Music Player

**KOVA** is a cross-platform music studio and streaming player built by **xeno** with Next.js App Router, React 19, Web Audio DSP, Three.js seasonal atmospheres, Firebase Firestore cloud sync, live `@vercel/analytics` Pro telemetry, and standalone desktop/mobile targets (Windows `.exe`, Linux `.deb`, and Android `.apk`).

> Full technical documentation lives in the **[KOVA Wiki](./wiki/Home.md)**.

---

## Core Capabilities

- **Official-Vocal Full-Track Multi-Source Streaming**
  - Ordered audio pipeline prioritizing official vocal releases (`jiosaavn` → `saavn_mirror` → `invidious` → `piped` → `audius` → `jamendo` → `youtube_music`) plus custom HTTPS add-on servers.
  - Strict track-matching heuristics (`lib/track-matcher.ts`) reject instrumental, type-beat, beats-only, karaoke, off-vocal, backing-track, and BGM uploads unless explicitly requested in the track title.
  - 9.5-second resolution timeout, synced center Play/Pause/Loading transport state (`lib/playback-sync.ts`), and automatic silent-stall mid-song recovery with in-place cache-busted reconnects.
- **Studio Audio Engine, Background Daemon & Synced Lyrics**
  - Web Audio 5-band parametric EQ with headphone compensation profiles (`flat`, `planar`, `open_back`, `iem`, `club_bass`, `vocal`), crossfade mixing, loudness normalization, spatial stereo widening, sleep timer, and OS Media Session hardware controls.
  - **Background Playback Daemon** (`lib/background-daemon.ts` + `electron/main.cjs`): Synthesized 2-second silent PCM WAV keep-alive anchor, unthrottled Blob Web Worker heartbeat, preserved unlocked `<audio>` element across track boundaries, and Electron `powerSaveBlocker` + close-to-background continuity.
  - **Synced LRC Lyrics** (`/api/lyrics`): Parallel LRCLIB + Lyrics.ovh lookup with stale-request guards, automatic retry, and manual Retry Sync controls.
- **Amplitude-Locked Hero Visualizer & Reactive Studio Cats**
  - The Hero Banner square music wave and both Studio Cats (Main White Cat + Companion Kitten) react strictly to live playing music amplitude, bass/mid/treble energy, and beats — resting completely still whenever audio is paused or silent.
- **Listening Stats & Complete Cloud/Local Reset**
  - Full listening analytics with complete paginated Firestore (`listeningEvents`) + `localStorage` reset that prevents stale local events from re-uploading.
- **Creator Console (`/admin`) with Live Real-Time Vercel Analytics Pro**
  - Role-verified Creator operations console (`lib/rbac.ts`, `firestore.rules`) featuring **Live Real-Time Vercel Analytics Pro** (`@vercel/analytics` + real-time Firestore telemetry mirror + optional Vercel REST API project enrichment):
    - Live Active Visitors, Pageviews, Unique Visitors, Bounce Rate, Avg Session Duration, Pages/Session, and interactive multi-series Area/Line graphs (`30m`, `24h`, `7d`, `30d`).
    - Core Web Vitals (`LCP`, `INP`, `CLS`, `FCP`, `TTFB`) P75 scores, Top Pages, Referrers, UTM Campaigns, Regions, Devices/OS/Browsers, Custom Events, and Live Event Stream.
  - Studio listening overview, 7-day trends, 24h UTC peak profile, feedback inbox, **Chosen Ones** management, and live **Online Member Finder**.
- **Exclusive Chosen Ones Shared Space & Online Member Finder (Inside Settings)**
  - Creator-granted **Chosen Ones** unlock a private shared space strictly inside **Settings** (completely removed from the public `/lounge` route and invisible to regular users) displaying real-time online status, current studio section, active track with one-click **Listen Along**, custom status notes, and listening stats.
  - **Find Online Members** is strictly disabled for general public and regular consumers:
    - **Chosen Ones** can search and discover **other online Chosen Ones and the Creator only** (never normal users or guests).
    - **Creator** can view and search **all active listeners across KOVA**, including signed-in members, Chosen Ones, and not-logged-in guests.
- **Offline Vault & Automatic Seasonal 3D Atmospheres**
  - IndexedDB audio caching (`lib/offline-vault.ts`) for instant offline playback and batch playlist downloading.
  - Calendar-aware Three.js atmospheres (**Winter Frost**, **Spring Blossom**, **Summer Solstice**, **Autumn Leaves**) synced across `/` and `/admin` in both Light and Dark modes.

---

## Screenshots

### Studio Player, Amplitude-Locked Wave & Reactive Cats
![KOVA Studio Player Home](./docs/screenshots/kova-home.jpg)

### Creator Console (`/admin`) — Live Real-Time Vercel Analytics Pro
![KOVA Creator Admin Console & Live Vercel Analytics](./docs/screenshots/kova-admin.jpg)

### Chosen Ones Shared Space & Find Online Members (Settings)
![KOVA Chosen Ones Shared Space & Online Member Finder](./docs/screenshots/kova-chosen-space.jpg)

---

## Project Structure

```text
app/
  layout.tsx                          # Root typography, theme bootstrap & KovaVercelAnalytics
  page.tsx                            # Main KOVA Studio Player entry
  admin/page.tsx                      # Creator-only Admin Console & Live Vercel Analytics Pro route
  api/                                # Route Handlers (catalog, search, full-audio, lyrics, oauth, admin/*)
components/
  KovaApp.tsx                         # Main studio player shell, queue, lyrics sync & cloud presence
  AdminConsoleView.tsx                # Creator Console (Vercel Analytics Pro, Chosen Ones, Online Members, Feedback)
  VercelAnalyticsPanel.tsx            # Interactive SVG multi-series charts, Web Vitals P75 & live event stream
  KovaVercelAnalytics.tsx             # Pure client @vercel/analytics + PerformanceObserver telemetry bridge
  ChosenOnesSpaceCard.tsx             # Exclusive Settings shared space for Creator & Chosen Ones
  OnlineMemberFinderCard.tsx          # Searchable live online member directory in Settings
  HomeHeroCard.tsx                    # Amplitude-locked square music wave & reactive Studio Cats
  SeasonalAtmosphere.tsx              # Shared frosted seasonal backdrop & Three.js overlay
lib/
  audio-engine.ts                     # Web Audio playback, EQ, mid-song recovery & wave frame sampling
  audio-wave.ts                       # Amplitude/PCM wave helpers with strictly zero idle motion
  background-daemon.ts                # 2s PCM WAV keep-alive, Blob Worker heartbeat & Wake Lock daemon
  playback-sync.ts                    # Play/Pause/Loading button sync & silent-stall detection
  track-matcher.ts                    # Official-vocal candidate scoring & instrumental/beat rejection
  kova-analytics-client.ts            # Client @vercel/analytics track() & telemetry emitter
  vercel-analytics-bridge.ts          # Pro KPI, time-series, attribution & Web Vitals P75 aggregator
  firebase.ts                         # Firebase Auth & Firestore real-time sync + paginated history reset
  rbac.ts                             # Creator/Chosen Ones RBAC, status derivation & online member search
wiki/                                 # Full KOVA Wiki documentation
electron/                             # Electron desktop main & preload scripts with background audio support
scripts/                              # Icon generation, standalone desktop & Android Capacitor build scripts
```

---

## Environment Variables

Copy `.env.example` to `.env.local` and configure only the integrations you need:

| Variable | Purpose |
| --- | --- |
| `SPOTIFY_CLIENT_ID`, `SPOTIFY_CLIENT_SECRET` | Optional Spotify OAuth & playlist sync credentials |
| `YOUTUBE_CLIENT_ID`, `YOUTUBE_CLIENT_SECRET` | Optional YouTube OAuth integration |
| `VERCEL_API_TOKEN`, `VERCEL_PROJECT_ID`, `VERCEL_TEAM_ID` | Optional Vercel REST API deployment metadata enrichment in `/admin` |
| `NEXT_PUBLIC_KOVA_API_ORIGIN` | Remote API origin used when packaging static Capacitor Android builds |
| `RESEND_API_KEY`, `SMTP_*`, `GMAIL_*`, `FEEDBACK_*` | Optional email delivery for listener feedback (`app/api/feedback/route.ts`) |

Firebase web configuration lives in `firebase-applet-config.json`, and security rules are defined in `firestore.rules`.

---

## Local Development & Verification

```bash
npm install
npm run dev
```

Open `http://localhost:3000` (and `/admin` for the Creator Console).

### Checks & Unit Tests

```bash
# TypeScript type checking
npx tsc --noEmit

# Unit tests (Node built-in test runner via tsx)
npx --yes tsx --test lib/*.test.ts

# ESLint (including Firestore Security Rules plugin)
npm run lint
```

---

## Production & Cross-Platform Builds

- **Web (`next build`)**:
  ```bash
  npm run build
  npm run start
  ```
- **Desktop (Windows `.exe` & Linux `.deb` via Electron)**:
  Automated in `.github/workflows/build-executables.yml`, or locally after `npm run build`:
  ```bash
  node scripts/prepare-standalone-desktop.mjs
  npx electron-builder --config electron-builder.yml
  ```
- **Android (`.apk` via Capacitor 6)**:
  ```bash
  KOVA_MOBILE_EXPORT=1 npm run build
  node scripts/prepare-android-web.mjs
  node scripts/configure-android-project.mjs
  ```
