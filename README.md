<div align="center">
  <img src="docs/assets/kova-mark.svg" width="104" alt="KOVA" />

  <h1>KOVA</h1>

  <p><strong>A studio-grade music player for the open web.</strong><br/>
  Local-first. Offline-ready. Skinnable. Runs in a tab, a desktop window, or an Android shell.</p>

  <p>
    <img alt="Next.js 15" src="https://img.shields.io/badge/Next.js-15-000000?style=flat-square&logo=nextdotjs&logoColor=white" />
    <img alt="React 19" src="https://img.shields.io/badge/React-19-087EA4?style=flat-square&logo=react&logoColor=white" />
    <img alt="TypeScript" src="https://img.shields.io/badge/TypeScript-5.9-3178C6?style=flat-square&logo=typescript&logoColor=white" />
    <img alt="Tailwind CSS 4" src="https://img.shields.io/badge/Tailwind-4-38BDF8?style=flat-square&logo=tailwindcss&logoColor=white" />
    <img alt="Electron" src="https://img.shields.io/badge/Electron-desktop-47848F?style=flat-square&logo=electron&logoColor=white" />
    <img alt="Capacitor" src="https://img.shields.io/badge/Capacitor-Android-53B9F4?style=flat-square&logo=capacitor&logoColor=white" />
  </p>

  <p>
    <a href="#quick-start">Quick start</a> ·
    <a href="#architecture">Architecture</a> ·
    <a href="docs/wiki/Home.md">Documentation</a> ·
    <a href="docs/wiki/Code-Map.md">Code map</a>
  </p>
</div>

![KOVA home screen](docs/assets/home.webp)

---

## What KOVA is

KOVA is a full music application, not a demo. It plays real audio from a stack of independent
sources, resolves and verifies streams so you get the full track instead of a 30-second preview,
keeps a searchable library of everything you have played, and works offline once you have cached it.

The whole client is one Next.js application. Server routes exist only where the browser cannot go
alone: signing requests to third-party APIs, proxying audio so CORS and hotlink rules do not apply,
verifying Firebase sessions, and sending mail.

| | |
|:--|:--|
| **Plays from** | Spotify, YouTube Music, JioSaavn, Audius, Invidious, Piped, Jamendo, plus user-added addon servers |
| **Resolves** | direct full-length audio candidates first, verified YouTube Music fallbacks second, preview clips rejected outright |
| **Sounds like** | 5-band EQ, six headphone profiles, spatial audio, crossfade, loudness normalisation, four quality tiers |
| **Remembers** | queue, position, likes, playlists, listening history, per-device settings — locally and, if signed in, in Firestore |
| **Works offline** | IndexedDB audio vault, service worker app shell, background playback daemon |
| **Fits anywhere** | responsive web, installable PWA, Electron desktop (Windows/Linux/macOS), Capacitor Android |

<details>
<summary><strong>More screens</strong></summary>

| Discover | Settings |
|---|---|
| ![Discover](docs/assets/discover.webp) | ![Settings](docs/assets/settings.webp) |

</details>

---

## Features

### Listening

- **Multi-source resolution.** Every track is resolved through a priority chain built from the
  sources you enable. Disabled sources are skipped, reordered sources are honoured, and addon servers
  you point at a URL join the same chain.
- **Full tracks, not previews.** Candidates shorter than 65 seconds, or flagged as preview clips, are
  discarded before playback starts.
- **Hardware-quality output.** Four quality modes (original / 16-bit lossless / 320 kbps / data saver)
  across codecs including FLAC, ALAC, WAV, AIFF, DSD64 and DSD128.
- **Studio controls.** 5-band EQ (sub, low, mid, presence, air), six headphone profiles, spatial
  audio, crossfade, loudness normalisation, playback-rate control, sleep timer.
- **Crossfade and endless modes.** Auto-mix keeps the next track warm; infinite mix keeps generating
  a queue so playback never stops at the end of a list.

### Discovery and library

- Live charts with real momentum maths — artist velocity, genre share, tempo distribution.
- Vibe search across genres, plus song/artist/album ranking that tolerates typos and unicode.
- Artist pages, album pages, playlist import from Spotify, YouTube, Apple Music, TIDAL, SoundCloud
  and M3U, with an in-app track matcher that scores candidates instead of trusting the first hit.
- Listening insights: top tracks, artist spread, session history.

### Data and identity

- Local-first: everything works signed out, stored in `localStorage` and IndexedDB.
- Sign in with Google to sync tracks, playlists and listening events to Firestore, and to unlock
  role-gated areas (VIP lounge, admin console).
- Sharing: playlists are serialised into a URL fragment that needs no backend to decode.

### Performance and comfort

- Device-tier probe runs before first paint and sets the rendering budget for the session.
- **Settings → Performance & Power**: presets plus six switches (reduce motion, blur, background
  effects, visualisers, shadows, 30 fps cap), applied instantly and persisted per device.
- **Settings → Interface style**: six skins — Xeno, Spotify, YouTube Music, Apple Music, SoundCloud,
  TIDAL — driven entirely by design tokens. Layout and behaviour never change.

| Metric | Now |
|:--|:--|
| First load JS, `/` | **423 kB** (was 590 kB) |
| Route chunk, `/` | **83.4 kB** (was 249 kB) |
| Long tasks, 8 s idle, 2-core profile | **0** (was 6, 563 ms) |
| Cover art shipped | **101 kB** WebP (was 4.2 MB JPEG) |
| Unit tests | **88 passing** across 22 files |

---

## Architecture

KOVA is a client-heavy app with a thin server. There is no database of its own — the server talks to
third-party APIs, and durable user data belongs to Firebase.

```mermaid
flowchart TB
  subgraph Browser
    Shell["KovaApp<br/>single client shell"]
    Engine["KovaAudioEngine<br/>resolve · play · EQ · spectrum"]
    Store[("localStorage<br/>settings · queue · cache")]
    Vault[("IndexedDB<br/>offline audio")]
    Daemon["Background daemon<br/>Media Session · wake lock"]
  end

  subgraph Next["Next.js route handlers"]
    Resolve["/api/audio-resolve<br/>/api/full-audio"]
    Proxy["/api/audio-proxy"]
    Catalog["/api/search · /api/catalog<br/>/api/artist · /api/album"]
    Lyrics["/api/lyrics"]
    Auth["/api/auth/role · /api/lounge/access"]
  end

  SourceA["Spotify · Deezer<br/>iTunes · JioSaavn"]
  SourceB["YouTube · Audius<br/>Invidious · Piped · Jamendo"]
  FB[("Firebase<br/>Auth + Firestore")]

  Shell --> Engine
  Shell --> Store
  Engine --> Vault
  Engine --> Daemon
  Engine --> Resolve
  Resolve --> SourceA
  Resolve --> SourceB
  Resolve --> Proxy
  Proxy --> Engine
  Shell --> Catalog
  Shell --> Lyrics
  Shell --> Auth
  Shell --> FB
  Auth --> FB
  Catalog --> SourceA
  Catalog --> SourceB
```

**Request lifecycle for one track**

1. `KovaAudioEngine.loadTrack()` asks `/api/audio-resolve` (or `/api/full-audio`) for candidates,
   sending the enabled source list as query parameters.
2. The handler fans out to the configured providers and returns `directAudio[]` (full-length direct
   files) plus `videoIds[]` (verified YouTube Music fallbacks).
3. The engine plays the first direct candidate through an `HTMLAudioElement`, routed through
   `/api/audio-proxy` when the origin blocks CORS.
4. If every direct candidate fails, it falls back to the YouTube IFrame player, cycling through
   verified IDs and rejecting preview-clip durations.
5. Playback state is mirrored to `localStorage`, to the Media Session API, and — when signed in — to
   Firestore listening events.

The full component-by-component map lives in the wiki: **[Code Map](docs/wiki/Code-Map.md)**.

### Tech stack

| Layer | Choice |
|---|---|
| Framework | Next.js 15 (App Router, route handlers, standalone output) |
| UI | React 19, Tailwind CSS 4, Motion, lucide-react |
| Audio | `HTMLAudioElement` + Web Audio (analyser, EQ) + YouTube IFrame API |
| 3D / canvas | three.js (lazy), canvas 2D visualisers |
| Auth and data | Firebase Auth (Google) + Firestore |
| Fonts | `next/font` — DM Sans and JetBrains Mono variable, Silkscreen and Oswald display |
| Desktop | Electron 35 + electron-builder |
| Mobile | Capacitor 6, static export (`KOVA_MOBILE_EXPORT=1`) |
| CI | GitHub Actions — builds `.exe`, `.deb` and `.apk` on tags |

---

## Quick start

```bash
git clone https://github.com/Jivaansh-Yadav/KOVA.git
cd KOVA
npm install
cp .env.example .env.local   # optional: every key has a working default path
npm run dev                  # http://localhost:3000
```

Nothing is required to boot: anonymous playback, local library, offline vault and skins all work
with an empty `.env.local`. Add keys only for the features you want:

| Variable | Unlocks |
|---|---|
| `NEXT_PUBLIC_KOVA_API_ORIGIN` | Point a static build (Android APK) at a remote backend |
| `SPOTIFY_CLIENT_ID` / `SPOTIFY_CLIENT_SECRET` | Spotify playlists and account linking |
| `YOUTUBE_CLIENT_ID` / `YOUTUBE_CLIENT_SECRET` | YouTube Music account linking |
| `FEEDBACK_TARGET_EMAIL`, `SMTP_*`, `GMAIL_*`, `RESEND_API_KEY` | In-app feedback delivery |
| `GITHUB_CREATOR_HANDLE`, `GITHUB_RELEASE_REPO` | About card and release feed |

### Scripts

| Command | Does |
|---|---|
| `npm run dev` | Next dev server |
| `npm run build` | Production build (`.next/standalone`) |
| `npm run start` | Serve the production build |
| `npm run lint` | ESLint |
| `npx tsx --test lib/*.test.ts` | Unit suite (node:test) — 88 tests |

### Project layout

```text
app/                 routes, layout, global CSS, route handlers
  api/               25 route handlers — audio, catalog, auth, admin, lounge, downloads
  lounge/ admin/     role-gated pages behind Firebase auth
components/          48 components — shell, views, panels, visualisers
lib/                 domain logic: audio engine, backends, queue, ranking, RBAC, settings
hooks/               PWA install and mobile helpers
electron/            desktop shell (main + preload)
scripts/             build-time helpers for Android, desktop and icons
public/              PWA icons, six WebP covers, service worker
docs/wiki/           documentation source for the GitHub wiki
```

---

## Desktop and mobile builds

The same source ships three ways.

- **Web / PWA** — `npm run build && npm run start`. The service worker caches the app shell and
  any audio you save offline.
- **Desktop** — `electron/main.cjs` starts the standalone server, opens a window, adds a tray, media
  keys and a settings surface. `npm run build` followed by electron-builder produces installers.
- **Android** — `KOVA_MOBILE_EXPORT=1` switches Next to a static export with `trailingSlash`; the
  scripts in `scripts/` rewrite API calls to `NEXT_PUBLIC_KOVA_API_ORIGIN` and generate icons before
  Capacitor packages the APK.

`.github/workflows/build-executables.yml` runs all three on every tag and attaches the artefacts to
the GitHub release. The in-app downloads panel does not hard-code release URLs: `lib/release-links.ts`
matches whatever assets a release actually contains, and `/api/github-release/download?target=` either
serves a bundled file from `public/releases/` or redirects on to the GitHub asset, so a renamed
installer degrades to the canonical latest-release URL instead of a 404.

---

## Documentation

Everything deeper than this page lives in the wiki sources under [`docs/wiki`](docs/wiki/Home.md):

| Page | Covers |
|---|---|
| [Home](docs/wiki/Home.md) | Orientation and index |
| [Architecture](docs/wiki/Architecture.md) | Layers, boundaries, request lifecycle |
| [Code Map](docs/wiki/Code-Map.md) | Every file, grouped by responsibility, with what it exports |
| [Audio Pipeline](docs/wiki/Audio-Pipeline.md) | Source chain, resolution, fallbacks, proxy rules |
| [State and Storage](docs/wiki/State-and-Storage.md) | State ownership, every storage key, sync rules |
| [Data Model](docs/wiki/Data-Model.md) | Core types and how they transform between layers |
| [Theming and Skins](docs/wiki/Theming-and-Skins.md) | Tokens, skins, moods, seasons, pre-paint scripts |
| [Performance](docs/wiki/Performance.md) | Device tiers, frame governor, measured budgets |
| [API Reference](docs/wiki/API-Reference.md) | Every route handler: inputs, outputs, auth |
| [Development](docs/wiki/Development.md) | Conventions, testing, debugging recipes |
| [Troubleshooting](docs/wiki/Troubleshooting.md) | Symptoms, causes, fixes |

---

## Contributing

1. Branch from `main`.
2. Keep domain logic in `lib/` and components thin — the shell is already the largest file in the repo.
3. Add a `node:test` file next to new logic in `lib/`; the suite is dependency-free on purpose.
4. Run `npm run build` and the unit suite before opening a PR.

## Credits

Built by **[xeno](https://github.com/harshthakur750556)**. Audio metadata and discovery courtesy of
Spotify, Deezer, iTunes, JioSaavn, Audius, Jamendo and YouTube Music; lyrics from LRCLIB and
lyrics.ovh.

No license file is present in this repository, so all rights are reserved by default — open an issue
before reusing the code elsewhere.
