# KOVA — Studio Music Player

**KOVA** is a cross-platform music studio and streaming player built by **xeno** with Next.js App Router, React 19, Web Audio DSP, Three.js seasonal atmospheres, Firebase Firestore cloud sync, and standalone desktop/mobile targets (Windows `.exe`, Linux `.deb`, and Android `.apk`).

---

## Core Capabilities

- **Full-Track Multi-Source Streaming & Resolution**
  - Ordered audio source pipeline across JioSaavn, Audius, YouTube Music / Invidious / Piped, Jamendo, and custom add-on servers.
  - Real-time search across songs, artists, albums, live charts, and Spotify playlist synchronization (`/api/playlists/live-default`).
- **Studio Audio Engine & DSP**
  - Web Audio 5-band parametric EQ with headphone compensation profiles (`flat`, `planar`, `open_back`, `iem`, `club_bass`, `vocal`), crossfade mixing, loudness normalization, spatial stereo widening, sleep timer, and Media Session hardware key integration.
  - Real-time synced LRC lyrics (`/api/lyrics`) and reactive OLED transport & spectrum visualizers.
- **Offline Vault**
  - Client-side IndexedDB audio caching (`lib/offline-vault.ts`) for instant offline playback and batch playlist downloading.
- **Automatic Seasonal 3D Atmospheres**
  - Calendar-aware seasonal theming (`lib/atmosphere.ts` + `components/ThreeSeasonalScene.tsx`) across **Winter Frost**, **Spring Blossom**, **Summer Solstice**, and **Autumn Leaves**, synchronized across `/`, `/admin`, and `/lounge` in both Light and Dark modes.
- **Firebase Cloud Sync, Creator Console (`/admin`), & VIP Lounge (`/lounge`)**
  - Google Sign-In via Firebase Authentication (`lib/firebase.ts`) with Firestore persistence for libraries, playlists, listening telemetry, and feedback.
  - **Creator Console (`/admin`)**: Role-verified creator operations view (`lib/rbac.ts`, `firestore.rules`) with 7-day listening activity, 24h peak UTC profile, top songs & genres, live listeners, feedback moderation, and VIP invite management.
  - **VIP Lounge (`/lounge`)**: Invite-only real-time listening room with live member presence, custom status notes, synced chat, and one-click track handoff back into the player.

---

## Project Structure

```text
app/
  layout.tsx                  # Root typography (Silkscreen, Great Vibes, Oswald, DM Sans, JetBrains Mono) & theme bootstrap
  page.tsx                    # Main KOVA Studio Player entry
  admin/page.tsx              # Creator-only Admin Console route
  lounge/page.tsx             # Invite-only VIP Lounge route
  api/                        # Next.js Route Handlers (catalog, search, full-audio, lyrics, oauth, admin, lounge)
components/
  KovaApp.tsx                 # Main studio player shell, playback queue, and state orchestration
  AdminConsoleView.tsx        # Creator analytics & VIP governance UI
  VipLoungeView.tsx           # Real-time VIP Lounge presence & chat UI
  SeasonalAtmosphere.tsx      # Shared frosted seasonal backdrop & Three.js overlay
  ThreeSeasonalScene.tsx      # Procedural Three.js seasonal particles
hooks/
  use-kova-theme.ts           # Synchronized theme, season mode, and CSS token hydration hook
lib/
  atmosphere.ts               # Seasonal detection, mood palettes, and glass CSS token generation
  audio-engine.ts             # Web Audio playback, EQ, crossfade, and spectrum analyzer
  firebase.ts                 # Firebase Auth & Firestore realtime subscriptions
  rbac.ts                     # Role resolution, VIP Lounge presence derivation, and admin analytics
  queue-engine.ts             # Priority queue, taste mix, and autoplay logic
electron/                     # Electron desktop main & preload scripts
scripts/                      # Icon generation, standalone desktop packaging, and Android static bundle scripts
```

---

## Environment Variables

Copy `.env.example` to `.env.local` and configure only the integrations you need:

| Variable | Purpose |
| --- | --- |
| `SPOTIFY_CLIENT_ID`, `SPOTIFY_CLIENT_SECRET` | Optional Spotify OAuth & playlist sync credentials |
| `YOUTUBE_CLIENT_ID`, `YOUTUBE_CLIENT_SECRET` | Optional YouTube OAuth integration |
| `NEXT_PUBLIC_KOVA_API_ORIGIN` | Remote API origin used when packaging static Capacitor Android builds |
| `RESEND_API_KEY`, `SMTP_*`, `GMAIL_*`, `FEEDBACK_*` | Optional email delivery for listener feedback (`app/api/feedback/route.ts`) |

Firebase web configuration lives in `firebase-applet-config.json`, and security rules are defined in `firestore.rules`.

---

## Local Development & Verification

Install dependencies and start the Next.js development server:

```bash
npm install
npm run dev
```

Open `http://localhost:3000` (with `/admin` for the Creator Console and `/lounge` for the VIP Lounge).

### Checks & Unit Tests

```bash
# TypeScript type checking
npx tsc --noEmit

# Unit tests (Node built-in test runner via tsx)
npx --yes tsx --test lib/*.test.ts

# ESLint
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
