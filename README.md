<div align="center">

<img src="./public/assets/readme/hero-banner.svg" alt="KOVA — Studio Music Player by xeno" width="100%" />

<br />

[![Releases](https://img.shields.io/github/v/release/harshthakur750556/KOVA?label=Releases&color=e86f3f&style=for-the-badge)](https://github.com/harshthakur750556/KOVA/releases)
[![Platforms](https://img.shields.io/badge/Platforms-Web%20%7C%20Android%20%7C%20Windows%20%7C%20Linux-141416?style=for-the-badge&logo=android&logoColor=defc5d)](https://github.com/harshthakur750556/KOVA/releases)
[![Edge Shield](https://img.shields.io/badge/Cloudflare-Anti--Bot%20%26%20Analytics-f38020?style=for-the-badge&logo=cloudflare&logoColor=white)](./middleware.ts)
[![Next.js](https://img.shields.io/badge/Next.js-App%20Router-000000?style=for-the-badge&logo=next.js)](./package.json)

<br />

**A cross-platform music studio and full-track streaming player built by [xeno](https://github.com/harshthakur750556).**
Stream from prioritized audio providers, explore synced lyrics, cache full tracks offline, control playback from native Android home-screen widgets, and sync everything across devices.

[Download Latest Build](https://github.com/harshthakur750556/KOVA/releases) · [Explore Wiki](./wiki/Home.md) · [Report an Issue](https://github.com/harshthakur750556/KOVA/issues)

</div>

<img src="./public/assets/readme/wave-divider.svg" alt="" width="100%" />

## Real UI Showcase

Every screenshot below is captured directly from the real KOVA Web, Desktop, and Android apps.

### Desktop Studio Home — Hero Wave, Mixes & Live Queue
<img src="./public/assets/screenshots/home-desktop.png" alt="KOVA Desktop Studio Home showing Hero Wave, Reactive Cat, Mixes, and Live Queue Dock" width="100%" />

<table>
  <tr>
    <td width="50%">
      <strong>Discover — Live Charts &amp; Momentum</strong><br /><br />
      <img src="./public/assets/screenshots/discover-charts.png" alt="KOVA Discover Live Charts view" width="100%" />
    </td>
    <td width="50%">
      <strong>Audio Sources &amp; Failover Settings</strong><br /><br />
      <img src="./public/assets/screenshots/settings-studio.png" alt="KOVA Settings Audio Sources priority view" width="100%" />
    </td>
  </tr>
  <tr>
    <td width="50%">
      <strong>Downloads &amp; Cross-Platform Releases Hub</strong><br /><br />
      <img src="./public/assets/screenshots/releases-hub.png" alt="KOVA Downloads and Releases Hub" width="100%" />
    </td>
    <td width="50%">
      <strong>Mobile Web &amp; Native Android Views (Light &amp; Dark)</strong><br /><br />
      <div align="center">
        <img src="./public/assets/screenshots/mobile-player.png" alt="KOVA Mobile Web Light Mode Player" width="46%" />
        &nbsp;
        <img src="./public/assets/screenshots/android-dark-library.png" alt="KOVA Native Android Dark Mode Library & Offline Cache" width="46%" />
      </div>
    </td>
  </tr>
</table>

<img src="./public/assets/readme/wave-divider.svg" alt="" width="100%" />

## Key Features

| Area | What KOVA Gives You |
| --- | --- |
| **Multi-Source Full-Track Streaming** | Prioritized routing across **JioSaavn HD**, **Audius**, **Archive.org**, **SoundCloud Non-DRM HLS**, **Invidious**, **Piped**, **Jamendo**, and **yt-dlp** with strict full-song verification (rejects 30s previews and unrelated uploads). |
| **Solid Opaque Panels, Lyrics & Queue** | High-contrast solid surfaces across the music controller deck, **Lyrics**, **Queue**, **Track Info**, and **Source Switcher** plates so text stays 100% legible over album art in both light and dark modes. |
| **Minimal HUD-Free Startup Animation** | Clean fullscreen opening and closing transition displaying only the kinetic morphing KOVA emblem (Poseidon Trident → Bird → Infinity Loop) with no surrounding progress bars, glow orbs, or status text. |
| **Smooth Repeat Slider & 1s Hold Gesture** | Tap Repeat to toggle; hold for **1 second** to open a solid theme-matched capsule slider (`1×`, `3×`, `5×`, `10×`, `15×`, `∞`) with continuous pointer dragging and spring deceleration. |
| **Adaptive Android Widgets (4 Sizes)** | **Turntable**, **Tiles**, **Mini 1×2**, and **Square 2×2** home-screen widgets with resize-safe layouts (no clipped buttons/text), proportional rounded cover-art clipping preserved at small sizes, and automatic Light/Dark theme switching following the mobile system theme (`CONFIGURATION_CHANGED`). |
| **Headless Background Playback** | Dedicated Android foreground playback service (Media3 ExoPlayer HLS + MediaPlayer) with gapless infinite `REPEAT_ONE`, plus Web/Desktop keep-alive continuity. |
| **Multi-Source Indie & Global Artist Search** | Parallel fan-out across **YouTube Music Innertube** (`lib/ytmusic-artist.ts`), **Deezer** artist graph, **Apple / iTunes** artist lookup (songs & albums), **JioSaavn** artist pages (`lib/jiosaavn-direct.ts`), and **Audius** fallback with channel-suffix normalization so indie and regional artists load full discographies. |
| **YT Music-Style Optical Blur Seam** | Crisp upper cover/artist artwork transitioning into the lower UI through a two-stage masked blur seam (immune to reduced-motion `backdrop-filter` stripping). |
| **Offline Audio Vault (IndexedDB)** | Batch-cache playlists with MIME, HTTP 206, and completeness checks (256 KB+ floor) for reliable airplane-mode listening. |
| **Interactive Signed-Out Feature Tour** | Before signing in via the menu bar, listeners can tap **Explore all features** to inspect every capability in an interactive modal with live category previews — cleanly hidden once signed in. |
| **Anti-Bot, Anti-Scraping & Cloudflare Analytics** | Edge `middleware.ts` + `robots.txt` blocking known scrapers, sliding-window API rate limits, strict security headers, official **Cloudflare Web Analytics** beacon, and privacy-preserving UTC-rotating daily visitor counts (`/api/analytics/cloudflare-beacon`). |
| **Exact APK Sizes & Dual Channels** | Signed versioned+dated installers for **Android Stable & Beta** (exact SI decimal MB + raw byte counts), **Windows `.exe`**, and **Linux `.deb`**. |

<img src="./public/assets/readme/wave-divider.svg" alt="" width="100%" />

## Architecture

<img src="./public/assets/readme/architecture-flow.svg" alt="KOVA cross-platform architecture flow diagram" width="100%" />

```text
app/
  layout.tsx                            # Fonts, theme bootstrap, Vercel + Cloudflare Analytics
  page.tsx                              # Main KOVA Studio Player
  auth/app-login/page.tsx               # Editorial Web / Android / Desktop auth handoff
  admin/page.tsx                        # Creator Console & Analytics
  api/                                  # Route handlers (catalog, search, full-audio, lyrics, analytics)
components/
  KovaApp.tsx                           # Studio shell, menu drawer, widget sync & playback coordinator
  KovaStartupSplash.tsx                 # HUD-free opening & closing kinetic emblem transition
  DesktopSyncedLyricsPane.tsx           # Solid high-contrast desktop synced lyrics panel
  SpotifyQueuePanel.tsx                 # Solid opaque queue management & autoplay panel
  FeaturesShowcaseModal.tsx             # Interactive signed-out feature explorer modal
  RepeatControlPopover.tsx              # Opaque, continuous-drag capsule repeat slider
  CloudflareAnalytics.tsx               # Cloudflare Web Analytics beacon + daily visitor ping
  MusicCoverBackdrop.tsx                # Progressive 2-stage optical blur seam
lib/
  security-shield.ts                    # Anti-bot, anti-scraping, origin guard & rate limiter
  cloudflare-analytics.ts               # Beacon config & privacy-preserving daily visitor aggregation
  widget-bridge.ts                      # Cross-platform widget snapshots & live position extrapolation
  music-backend.ts                      # Multi-source resolver & indie artist catalog engine
  ytmusic-artist.ts                     # Keyless YouTube Music Innertube artist search & browse client
  jiosaavn-direct.ts                    # Direct JioSaavn stream decoder & artist page fetcher
  artist-parser.ts                      # Credit splitting, suffix stripping & resilient artist matching
  cover-palette.ts                      # Dominant cover extraction & opaque adaptive surface tokens
middleware.ts                           # Edge anti-bot, rate-limit & security headers middleware
public/robots.txt                       # Search/scraper crawler policy
scripts/
  configure-android-project.mjs         # Capacitor Android widgets (Turntable, Tiles, 1×2, 2×2) & service
  prepare-app-icons.mjs                 # App icons & static widget preview generator
```

<img src="./public/assets/readme/wave-divider.svg" alt="" width="100%" />

## Environment Variables

| Variable | Purpose |
| --- | --- |
| `NEXT_PUBLIC_CF_WEB_ANALYTICS_TOKEN` | Cloudflare Web Analytics site token so Cloudflare displays daily visitors & pageviews |
| `CF_VISITOR_HASH_SALT` | Optional server salt for UTC-rotating daily visitor hashes |
| `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID` | Required in GitHub Secrets to auto-deploy the Worker from Stage 4 of `kova-pipeline.yml` |
| `NEXT_PUBLIC_KOVA_API_ORIGIN` | Remote API origin packaged into static Capacitor Android builds |
| `SPOTIFY_CLIENT_ID`, `SPOTIFY_CLIENT_SECRET` | Optional Spotify OAuth & playlist sync |
| `YOUTUBE_CLIENT_ID`, `YOUTUBE_CLIENT_SECRET` | Optional YouTube OAuth |
| `VERCEL_API_TOKEN`, `VERCEL_PROJECT_ID`, `VERCEL_TEAM_ID` | Optional Vercel Analytics REST metadata in `/admin` |

---

## Local Development & Builds

```bash
# Install & run locally
npm install
npm run dev

# Type check & unit tests
npx tsc --noEmit
npx --yes tsx --test lib/*.test.ts

# Deploy web app to Cloudflare Workers
npm run cf:build
npx wrangler deploy

# Prepare Android project assets & native widgets
KOVA_MOBILE_EXPORT=1 npm run build
node scripts/prepare-android-web.mjs
node scripts/prepare-app-icons.mjs
node scripts/configure-android-project.mjs
```

<div align="center">

<br />

<sub>Built with passion by <strong>xeno</strong> · <a href="https://github.com/harshthakur750556/KOVA/releases">Latest Releases</a> · <a href="./wiki/Home.md">Documentation Wiki</a></sub>

</div>
