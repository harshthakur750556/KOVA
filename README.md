<div align="center">

<img src="./public/assets/readme/hero-banner.svg" alt="KOVA — Studio Music Player by xeno" width="100%" />

<br /><br />

[![Releases](https://img.shields.io/github/v/release/harshthakur750556/KOVA?label=Releases&color=e86f3f&style=for-the-badge)](https://github.com/harshthakur750556/KOVA/releases)
[![Platforms](https://img.shields.io/badge/Web%20%7C%20Android%20%7C%20Windows%20%7C%20Linux-141416?style=for-the-badge&logo=android&logoColor=defc5d)](https://github.com/harshthakur750556/KOVA/releases)
[![Next.js](https://img.shields.io/badge/Next.js-App%20Router-000000?style=for-the-badge&logo=next.js)](./package.json)
[![Edge Shield](https://img.shields.io/badge/Cloudflare-Edge%20Shield-f38020?style=for-the-badge&logo=cloudflare&logoColor=white)](./middleware.ts)

<h3>A calm, high-craft music studio &amp; full-track streaming player by <a href="https://github.com/harshthakur750556">xeno</a>.</h3>

<p>
  Multi-source full-track audio · Context-aware 3D queue · Threaded Möbius repeat slider · Adaptive Android widgets · Offline vault
</p>

<br />

<a href="https://github.com/harshthakur750556/KOVA/releases"><strong>Download Latest Build</strong></a>
&nbsp;·&nbsp;
<a href="./wiki/Architecture.md"><strong>Architecture Docs</strong></a>
&nbsp;·&nbsp;
<a href="https://github.com/harshthakur750556/KOVA/issues"><strong>Report an Issue</strong></a>

</div>

<br />

<img src="./public/assets/readme/wave-divider.svg" alt="" width="100%" />

## Interface Showcase

<div align="center">
  <img src="./public/assets/screenshots/home-desktop-studio.jpg" alt="KOVA Obsidian Desktop Studio Home with LED wave, studio cat, curated mixes, synced lyrics, and live queue" width="100%" />
  <br />
  <sub><b>Desktop Studio Home</b> — Obsidian canvas, signal-orange transport deck, amplitude-reactive LED wave &amp; cat, curated mixes, live lyrics, and synced queue dock.</sub>
</div>

<br />

<table>
  <tr>
    <td width="50%" valign="top">
      <img src="./public/assets/screenshots/queue-3d-showcase.jpg" alt="KOVA Full-Screen 3D Portrait Queue Carousel on pure black with playlist tabs and List Mode toggle" width="100%" />
      <br />
      <strong>Full-Screen 3D Portrait Queue</strong><br />
      <sub>Pure <code>#000000</code> stage with tall vertical album covers, soft floor reflections, deciphering track typography, context-aware playlist/matching tabs, and an instant <b>List Mode</b> toggle.</sub>
    </td>
    <td width="50%" valign="top">
      <img src="./public/assets/screenshots/repeat-widgets-showcase.jpg" alt="KOVA Möbius-strip infinity repeat slider and native Android Turntable and Tiles widgets" width="100%" />
      <br />
      <strong>Möbius Repeat Slider &amp; Android Widgets</strong><br />
      <sub>Hold Repeat for 1s to glide across <code>1×–∞</code> inside a clipped threaded Möbius infinity canvas. Home-screen <b>Turntable</b> and <b>Tiles</b> widgets stay 1-to-1 synced with the in-app queue.</sub>
    </td>
  </tr>
</table>

<br />

<img src="./public/assets/readme/wave-divider.svg" alt="" width="100%" />

## Core Capabilities

<table>
  <tr>
    <td width="50%" valign="top">
      <h4>Playback &amp; Audio Sources</h4>
      <ul>
        <li><b>Multi-Source Full-Track Engine</b> — Prioritized failover across <b>JioSaavn HD</b>, <b>Audius</b>, <b>Archive.org</b>, <b>SoundCloud Non-DRM HLS</b>, <b>Invidious</b>, <b>Piped</b>, <b>Jamendo</b>, and <b>yt-dlp</b> with strict full-song verification.</li>
        <li><b>Indie &amp; Global Artist Search</b> — Parallel fan-out across YouTube Music Innertube, Deezer, Apple/iTunes, JioSaavn, and Audius so full discographies load reliably.</li>
        <li><b>Synced Lyrics Engine</b> — High-contrast LRC lyrics panel with timestamped scrolling, stale-request guards, and fallback lookup providers.</li>
        <li><b>Headless Background Playback</b> — Android foreground Media3 service with gapless infinite loop plus Web &amp; Electron keep-alive continuity.</li>
      </ul>
    </td>
    <td width="50%" valign="top">
      <h4>Queue, Controls &amp; Craft</h4>
      <ul>
        <li><b>Context-Aware Synced Queue</b> — Full album/playlist tab when playing a collection, hidden cleanly for standalone tracks (showing <i>Matching Songs</i> only). Zero 40-song cap across full-screen, mini player, and widgets.</li>
        <li><b>3D Gallery &amp; List Switch</b> — Defaults to the vertical 3D cover stage with an instant toggle to the classic scrollable list inside the full-screen music control queue.</li>
        <li><b>Threaded Möbius Repeat Slider</b> — Tap Repeat to toggle; hold 1s to glide across <code>1×</code>, <code>3×</code>, <code>5×</code>, <code>10×</code>, <code>15×</code>, and <code>∞</code> with a canvas-clipped Möbius-to-infinity animation.</li>
        <li><b>Scroll-Aware Decipher Reveal</b> — Crisp character-by-character decipher motion across headers, cards, titles, and newly scrolled content without hurting frame rate.</li>
      </ul>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <h4>Native Android &amp; Desktop</h4>
      <ul>
        <li><b>Adaptive Home Widgets (4 Sizes)</b> — <b>Turntable</b>, <b>Tiles</b>, <b>Mini 1×2</b>, and <b>Square 2×2</b> widgets with resize-safe layouts, centered equalizer bars, unified signal-orange repeat slider, and automatic light/dark theme switching.</li>
        <li><b>Offline Audio Vault (IndexedDB)</b> — Batch playlist caching with MIME, HTTP 206, and 256 KB+ integrity checks for dependable offline listening.</li>
        <li><b>Cross-Platform Releases</b> — Dual-channel Android APKs (<b>Stable</b> &amp; <b>Beta</b>), Windows <code>.exe</code>, Linux <code>.deb</code>, and installable PWA.</li>
      </ul>
    </td>
    <td width="50%" valign="top">
      <h4>Performance, Design &amp; Protection</h4>
      <ul>
        <li><b>Battery-First Architecture</b> — Reduced idle animations, throttled mobile canvas loops (~24 fps), dynamic panel unmounting, and minimal DOM layers in the 3D carousel.</li>
        <li><b>Optical Blur Seam &amp; Solid Panels</b> — Crisp home artwork bleeding softly into opaque, legible lyrics, queue, and track-info surfaces across themes.</li>
        <li><b>Interactive Signed-Out Feature Tour</b> — Tap <b>Explore all features</b> in the menu bar to browse KOVA's live capabilities before signing in.</li>
        <li><b>Edge Shield</b> — <code>middleware.ts</code> and <code>robots.txt</code> enforce bot filtering, sliding-window rate limits, and strict security headers.</li>
      </ul>
    </td>
  </tr>
</table>

<br />

<img src="./public/assets/readme/wave-divider.svg" alt="" width="100%" />

## Architecture

<img src="./public/assets/readme/architecture-flow.svg" alt="KOVA cross-platform architecture flow diagram" width="100%" />

<br />

```text
app/
  layout.tsx                            # Fonts, theme bootstrap & metadata
  page.tsx                              # Main KOVA Studio Player
  auth/app-login/page.tsx               # Web, Android & Desktop sign-in handoff
  api/                                  # Catalog, search, full-audio & lyrics routes
components/
  KovaApp.tsx                           # Studio shell, menu drawer & playback coordinator
  MobileNowPlayingSheet.tsx             # Full-screen player, 3D/list queue & tabs
  QueueCoverGallery3D.tsx               # Tall portrait 3D cover carousel with reflections
  HeaderMorphPlayer.tsx                 # Mini bar & synced horizontal queue strip
  SpotifyQueuePanel.tsx                 # Classic scrollable queue list fallback
  InfinityLineCanvas.tsx                # Clipped threaded Möbius-to-infinity canvas
  RepeatControlPopover.tsx              # Hold-to-glide capsule repeat slider
  GlobalDecipherEngine.tsx              # Shared scroll-aware text decipher engine
  FeaturesShowcaseModal.tsx             # Signed-out interactive feature explorer
  MusicCoverBackdrop.tsx                # Two-stage optical blur backdrop seam
lib/
  queue-engine.ts                       # Unified playlist & matching-song queue builder
  widget-bridge.ts                      # Cross-platform widget snapshots & live sync
  music-backend.ts                      # Multi-source resolver & artist catalog engine
  ytmusic-artist.ts                     # Keyless YouTube Music artist search & browse
  jiosaavn-direct.ts                    # Direct JioSaavn stream decoder & artist lookup
  artist-parser.ts                      # Resilient credit splitting & artist matching
  security-shield.ts                    # Anti-bot, origin guard & rate limiter
middleware.ts                           # Edge protection & security headers
scripts/
  configure-android-project.mjs         # Native Android widgets & background service
  prepare-app-icons.mjs                 # App icons & widget preview assets
```

<br />

<img src="./public/assets/readme/wave-divider.svg" alt="" width="100%" />

## Configuration

| Variable | Description |
| --- | --- |
| `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID` | GitHub Secrets used to deploy the Worker in CI |
| `NEXT_PUBLIC_KOVA_API_ORIGIN` | Remote API origin bundled into static Android builds |
| `SPOTIFY_CLIENT_ID`, `SPOTIFY_CLIENT_SECRET` | Optional Spotify OAuth & playlist import |
| `YOUTUBE_CLIENT_ID`, `YOUTUBE_CLIENT_SECRET` | Optional YouTube OAuth integration |
| `JAMENDO_CLIENT_ID` | Optional Jamendo open-music API client ID |

---

## Local Development & Builds

```bash
# 1. Install dependencies & run locally
npm install
npm run dev

# 2. Type-check & run unit tests
npx tsc --noEmit
npx --yes tsx --test lib/queue-engine.test.ts lib/repeat-logic.test.ts lib/widget-bridge.test.ts lib/track-matcher.test.ts

# 3. Deploy web app to Cloudflare Workers
npm run cf:build
npx wrangler deploy

# 4. Prepare Android assets & native widgets
KOVA_MOBILE_EXPORT=1 npm run build
node scripts/prepare-android-web.mjs
node scripts/prepare-app-icons.mjs
node scripts/configure-android-project.mjs
```

<br />

<div align="center">

<sub>Crafted by <strong>xeno</strong> · <a href="https://github.com/harshthakur750556/KOVA/releases">Releases</a> · <a href="./wiki/Architecture.md">Architecture</a> · <a href="./wiki/Chosen-Ones-and-Presence.md">Chosen Ones</a></sub>

</div>
