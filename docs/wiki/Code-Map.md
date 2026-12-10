# Code Map

Every file in the repository, grouped by responsibility. Line counts are from the branch this page was
written on; treat them as approximate weights, not contracts.

```text
app/          3 pages + 25 route handlers + 3 stylesheets   ~3.9k lines
components/   48 components                                  ~17.7k lines
lib/          34 domain modules + 22 test files              ~13.3k lines
hooks/        2 hooks                                         ~26 lines
electron/     desktop shell                                   ~402 lines
scripts/      5 build-time helpers                            ~557 lines
```

---

## `app/` — routing, shell, stylesheet

| File | Lines | Responsibility |
|---|---:|---|
| `layout.tsx` | 119 | Fonts, metadata, providers, and the three pre-paint scripts (perf → theme → skin, in that order) |
| `page.tsx` | 10 | `ErrorBoundary` + `KovaApp`. The only product route |
| `manifest.ts` | 23 | PWA manifest: name, icons, standalone display, theme colour |
| `globals.css` | 133 | Tailwind 4 entry, token definitions, base element styles |
| `perf-layer.css` | 125 | Keyed on `data-kova-motion/blur/bgfx/vis/shadow/fps` — the CSS half of the performance switches |
| `skins.css` | 372 | Per-skin token blocks, radius ladder, and the ~10 overrides tokens cannot express |
| `admin/page.tsx` | 325 | Role-gated admin console, outside the shell |
| `lounge/page.tsx` | 348 | Role-gated VIP lounge, outside the shell |

### Route handlers

All handlers are stateless, return JSON, and never expose keys. `auth` column: **none** = public,
**session** = requires `Authorization: Bearer <firebase-id-token>` verified server-side.

| Route | Method | Auth | What it does |
|---|---|---|---|
| `api/search` | GET `?q=` | none | Cross-provider search → normalised `Track[]` |
| `api/catalog` | GET `?category=` | none | Home shelves and category feeds |
| `api/album` | GET `?id=` | none | Album detail and tracks |
| `api/artist` | GET `?name=` | none | Artist profile, top tracks, albums |
| `api/recommendations` | POST | none | Taste-scored candidates for autoplay |
| `api/lyrics` | GET `?title=&artist=` | none | LRCLIB → lyrics.ovh → plain-text fallback, returns LRC + source label |
| `api/full-audio` | GET `?title=&artist=` | none | Direct full-length audio candidates (server-side verification) |
| `api/audio-resolve` | GET `?title=&artist=&sources=` | none | Ordered candidate list: direct URLs then verified video ids |
| `api/audio-proxy` | GET `?url=` | none | Streams audio bytes with `Range`, allow-listed hosts only |
| `api/video` | GET `?title=` | none | Official music video resolution for the video mode |
| `api/harvest` | POST | none | Imports an external playlist URL (Spotify, YouTube, Apple, TIDAL, SoundCloud, M3U) into tracks |
| `api/playlists/live-default` | GET `?fresh=` | none | Curated live playlist for first run |
| `api/playlists/sync` | POST | session | Writes imported playlists to Firestore on behalf of the caller |
| `api/auth/role` | GET | session | Verified role for the caller (`user` / `vip` / `admin`) |
| `api/lounge/access` | GET | session | Whether the caller may enter the lounge, plus reason |
| `api/admin/overview` | GET | session + admin | Aggregated analytics for the console |
| `api/admin/roles` | POST, DELETE | session + admin | Grant / revoke roles and VIP invites |
| `api/oauth/spotify/url` | GET | none | Builds the Spotify authorise URL with state |
| `api/oauth/spotify/callback` | GET | none | Exchanges code, posts the token back to the opener window |
| `api/oauth/youtube/url` | GET | none | Builds the Google authorise URL |
| `api/oauth/youtube/callback` | GET | none | Exchanges code, posts the token back |
| `api/feedback` | POST | none | Validates and mails a feedback submission (SMTP / Gmail / Resend) |
| `api/creator-avatar` | GET | none | Resolves the maintainer avatar from GitHub, cached |
| `api/github-release` | GET | none | Latest release + assets for the downloads panel |
| `api/github-release/download` | GET `?target=` | none | Streams `public/releases/<file>` if shipped, else 302s to the matching GitHub asset, else to the canonical latest URL |

Pattern shared by every handler: parse and clamp query input → call `lib/music-backend` or
`lib/server-auth` → `NextResponse.json(...)` → on failure return `{ error }` with a 4xx/5xx, never an
HTML page.

---

## `components/` — shell, views, panels, visualisers

### The shell

| File | Lines | Responsibility |
|---|---:|---|
| `KovaApp.tsx` | 4635 | Orchestrator: navigation, library, queue, playback, devices settings, persistence, effects |
| `Sidebar.tsx` | 282 | Desktop navigation, playlist list, theme toggle, install prompt |
| `MobileBottomBar.tsx` | 192 | Four-tab mobile nav plus mini player |
| `MobileNowPlayingSheet.tsx` | 496 | Full-screen mobile player: art, transport, queue, lyrics |
| `RightStudioDock.tsx` | 365 | Desktop right rail: now playing, lyrics, queue tabs |
| `OledTransportDeck.tsx` | 535 | Bottom transport: scrubber, meters, volume, output controls |
| `FloatingWidget.tsx` | 183 | Detachable mini player |
| `ErrorBoundary.tsx` | 49 | Catches render errors, offers reset |
| `ApiOriginBridge.tsx` | 30 | Publishes the API origin so static builds can resolve `/api/*` |
| `ScrollReveal.tsx` | 53 | Shared enter animation wrapper |
| `KeyboardShortcutsModal.tsx` | 73 | Shortcut reference |

### Views (one per `NavSection`)

| File | Lines | Binds to |
|---|---:|---|
| `HomeHeroCard.tsx` | 522 | Hero: pixel greeting, resume card, waveform canvas |
| `HomeCategoryShelf.tsx` | 79 | Horizontal shelf used by home rows |
| `SearchStudioView.tsx` | 411 | `activeNav: 'search'` overlay, debounced query, grouped results |
| `DiscoverRankingSection.tsx` | 350 | `activeNav: 'discover'` — chart leaders |
| `DiscoverLiveCharts.tsx` | 356 | `activeNav: 'discover'` — SVG momentum / genre / tempo charts |
| `PlaylistsHubView.tsx` | 181 | `activeNav: 'playlists'` — library grid |
| `PlaylistDetailView.tsx` | 462 | `activeNav: 'playlists'` + selected playlist |
| `ArtistDetailView.tsx` | 431 | `activeNav: 'artist'` |
| `InsightsPanel.tsx` | 316 | `activeNav: 'insights'` — listening stats |
| `HarvestPanel.tsx` | 600 | `activeNav: 'harvest'` — service configuration and playlist import |
| `CloudSyncPanel.tsx` | 236 | `activeNav: 'sync'` — account, device sync, connection state |
| `DeviceShowcasePanel.tsx` | 242 | `activeNav: 'platforms'` — downloads, installers, releases |
| `SettingsHubView.tsx` | 397 | `activeNav: 'settings'` — composes the cards below |

### Panels and cards

| File | Lines | Responsibility |
|---|---:|---|
| `AudioSourcesPanel.tsx` | 314 | Enable, reorder and add sources and addon servers |
| `AppearanceSettingsCard.tsx` | 139 | Six skin cards with abstract previews |
| `PerformanceSettingsCard.tsx` | 176 | Presets plus six switches, "Custom" detection |
| `TrackSourceSwitcher.tsx` | 207 | Per-track manual source override |
| `TrackCard.tsx` | 174 | List/grid track row; skips observers on low-end |
| `AlbumArt.tsx` | 40 | Cover with a deterministic gradient fallback |
| `AddToPlaylistModal.tsx` | 164 | Attach a track to a playlist |
| `SharePlaylistModal.tsx` | 142 | Encodes a playlist into a share URL |
| `SortRadioDropdown.tsx` | 164 | Playlist sort/filter menu (options from `lib/playlist-filters`) |
| `SpotifyQueuePanel.tsx` | 414 | Queue tab: reorder, remove, jump |
| `LyricsDrawer.tsx` | 235 | Synced lyric scroller with active-line tracking |
| `CreatorProfileCard.tsx` | 182 | About card, avatar, links |
| `FeedbackSectionCard.tsx` | 332 | Feedback form (rating, category, message) |
| `KovaLogo.tsx` | 197 | Pixel wordmark / mark |
| `AdminConsoleView.tsx` | 659 | Admin tables: users, roles, invites, activity |
| `VipLoungeView.tsx` | 633 | Lounge: presence, chat, shared now-playing |

### Visualisers

| File | Lines | Responsibility |
|---|---:|---|
| `SyncedStudioWave.tsx` | 208 | Canvas oscilloscope fed by the shared `AudioWaveFrame`, phase-locked to the transport and driven through `startFrameLoop` |
| `ControllerAudioWaveBg.tsx` | 315 | 14-bar spectrum ribbon behind the hero card |
| `SquareWaveBackdrop.tsx` | 191 | Micro-square wave grid driven by analyser data |
| `SeasonalAtmosphere.tsx` | 153 | Lazy WebGL seasonal layer + viewport overlay; bails on low tier |
| `ThreeSeasonalScene.tsx` | 724 | three.js scene: terrain, foliage, particles, per-season palettes |
| `SnowPilePhysicsCanvas.tsx` | 245 | Winter-only piling snow physics over UI ledges |

### Providers

| File | Lines | Responsibility |
|---|---:|---|
| `PerfProvider.tsx` | 156 | Holds perf settings, resolves flags, applies document attributes, exposes `setPreset` / `toggleFlag` |
| `SkinProvider.tsx` | 54 | Holds the active skin and its forced colour mode |

---

## `lib/` — domain modules

### Audio

| File | Lines | Exports | Responsibility |
|---|---:|---|---|
| `audio-engine.ts` | 1779 | `KovaAudioEngine`, `HEADPHONE_PROFILE_EQ`, `loadYouTubeIframeApi` | Resolution → playback state machine over `HTMLAudioElement` + YouTube IFrame, with EQ, spectrum, crossfade, watchdog timers |
| `music-backend.ts` | 3041 | `resolveTrackStreamUrl`, `resolveDirectFullAudioStream`, `resolveFullAudioCandidates`, `searchRealMusicBackend`, `fetchHomeMusicHub`, `fetchDiscoverFeed`, `fetchArtistPageData`, `fetchAlbumTracksLive`, `fetchDeezerGlobalCharts`, `fetchSpotifyPublicPlaylist`, … | Every third-party integration. Server-side only for keyed APIs |
| `sources-config.ts` | 252 | `DEFAULT_AUDIO_SOURCES`, `buildPreferredSourceOrder`, `normalizeSourcesState`, `addAddonServer`, `serializeSourcesQueryParams` | Source enable/order/addon persistence |
| `offline-vault.ts` | 88 | `saveOfflineAudioBlob`, `getOfflineAudioBlob`, `listOfflineTrackIds`, `renderProceduralWavBlob` | IndexedDB audio blob store |
| `audio-wave.ts` | 207 | `AudioWaveFrame`, `buildClockSyncedWaveFrame`, `computeTimeDomainAmplitude`, `sampleNormalizedWaveform`, `resampleBands` | The one frame shape every visualiser draws, so hero, deck and sheet stay phase- and amplitude-locked |
| `background-daemon.ts` | 133 | `KovaBackgroundDaemon` | Wake lock, silent keep-alive element, Media Session sync |

### Queue, taste, discovery

| File | Lines | Exports | Responsibility |
|---|---:|---|---|
| `queue-engine.ts` | 239 | `mergeUniqueTracks`, `buildPlaylistQueue`, `buildTasteQueue`, `buildEndlessMixTracks`, `enqueueTrackNext`, `reorderQueueItem`, `getUpcomingFromContext` | Pure queue maths |
| `recommendation-engine.ts` | 276 | `buildUserTasteProfile`, `scoreRecommendationCandidate`, `rankSmartAutoplayQueue` | Scores candidates against a taste profile |
| `infinite-mix.ts` | 276 | `buildHomeMixes`, `buildRecentlyPlayedTracks`, `pickNextInfiniteBatchQuery`, `shouldPrefetchInfiniteQueue` | Endless home/autoplay feeds |
| `search-engine.ts` | 285 | `rankSearchTracks`, `rankSearchArtists`, `rankSearchAlbums`, `normalizeSearchText` | Typo-tolerant relevance ranking |
| `track-matcher.ts` | 401 | `scoreTrackMatch`, `selectVerifiedYouTubeCandidates`, `parseDurationLabel` | Decides whether a candidate is *the same recording* |
| `discover-analytics.ts` | 106 | `buildArtistMomentumSeries`, `buildGenreDistribution`, `buildTempoBuckets` | Chart geometry |
| `discover-rankings.ts` | 38 | `buildYearArtistRankings`, `formatFansCompact` | Rank tables |
| `platinum-analytics.ts` | 117 | `computeListeningInsights` | Library statistics |

### Library and text

| File | Lines | Exports | Responsibility |
|---|---:|---|---|
| `playlist-filters.ts` | 86 | `filterAndSortPlaylistTracks`, `formatShortDate` | Sort/filter options |
| `playlist-share.ts` | 130 | `encodeSharedPlaylist`, `decodeSharedPlaylist`, `buildPlaylistShareUrl` | URL-safe playlist sharing |
| `audio-utils.ts` | 170 | `formatTime`, `detectCodecFromFilename`, `parseArtistAndTitle`, `groupTracksIntoAlbums`, `computeStorageStats` | Formatting and inference helpers |
| `lyrics-engine.ts` | 108 | `parseLrc`, `getActiveLyricIndex`, `cleanTrackTitleForSearch`, `parseExternalTracklistText` | LRC parsing and tracklist scraping |

### Presentation

| File | Lines | Exports | Responsibility |
|---|---:|---|---|
| `atmosphere.ts` | 343 | `MOOD_THEMES`, `SEASONS`, `getMoodCssTokens`, `detectSeasonForDate`, `resolveActiveSeason` | Mood palettes and seasonal behaviour |
| `ui-skins.ts` | 144 | `SKINS`, `applySkin`, `readSkin`, `SKIN_BOOTSTRAP_SCRIPT` | Skin registry and pre-paint application |
| `perf-profile.ts` | 168 | `detectPerfTier`, `applyPerfTier`, `startFrameLoop`, `isLowEnd`, `PERF_BOOTSTRAP_SCRIPT` (re-export) | Device probe and frame governor |
| `perf-settings.ts` | 172 | `RICH_FLAGS`, `SAVER_FLAGS`, `BALANCED_FLAGS`, `resolveFlags`, `applyFlagsToDocument`, `PERF_BOOTSTRAP_SCRIPT` | User-facing performance settings and the pre-paint script |
| `pixel-hero.ts` | 453 | `KOVA_LOGO_FRAMES`, glyph bitmaps, rasteriser | Pixel-art wordmark and hero greeting |
| `snow-physics.ts` | 220 | `createSnowSimulation`, `stepSnowSimulation`, `disturbSnowAtPoint` | Deterministic snow simulation |
| `utils.ts` | 6 | `cn` | Class merging |

### Identity and platform

| File | Lines | Exports | Responsibility |
|---|---:|---|---|
| `firebase.ts` | 961 | `auth`, `db`, `subscribeAuth`, `signInWithGoogleVault`, `saveTrackToCloud`, `subscribeUserTracks`, `reportPresenceHeartbeat`, `subscribeLoungeMessages`, `submitFeedbackToCloud`, … | All client-side Firebase: auth, Firestore CRUD, listeners |
| `server-auth.ts` | 271 | `verifyFirebaseRequest`, `VerifiedSession`, `firestoreGetDoc`, `firestoreListCollection`, `firestoreSetDoc`, `firestoreDeleteDoc`, `extractBearerToken` | Verifies Firebase ID tokens and reads/writes Firestore over REST — no admin SDK |
| `rbac.ts` | 330 | `resolveEffectiveRole`, `canAccessAdmin`, `canAccessVipLounge`, `computeAdminAnalytics` | Roles, invariants (`PRIMARY_ADMIN_EMAIL`), analytics |
| `platform-env.ts` | 71 | `readBrowserPlatformSignals`, `isInstalledAppEnvironment`, `isMobileEnvironment`, `shouldHideAppsSectionInSettings` | Decides which install/desktop UI applies to this client |
| `release-links.ts` | 128 | `RELEASE_TARGET_SPECS`, `resolveReleaseTargets`, `buildDirectDownloadEndpoint`, `buildCanonicalLatestDownloadUrl`, `getReleaseTargetSpec` | Maps release assets to Windows/Linux/Android download targets |
| `api-url.ts` | 27 | `resolveApiUrl`, `getApiOrigin`, `normalizeApiOrigin` | Web ↔ static-build API origin seam |
| `feedback.ts` | 96 | `validateFeedbackPayload`, `escapeHtml`, `FEEDBACK_CATEGORIES` | Server-side validation and escaping |
| `catalog.ts` | 20 | `INITIAL_TRACKS`, `INITIAL_PLAYLISTS`, `DISCOVER_CHANNELS` | Seed data for first paint |
| `types.ts` | 258 | 30+ types | The vocabulary of the whole app |

### Tests

22 files beside the modules they cover, using `node:test`:

`api-url`, `atmosphere`, `audio-utils`, `audio-wave`, `discover-analytics`, `discover-rankings`,
`feedback`, `infinite-mix`, `lyrics-engine`, `pixel-hero`, `platinum-analytics`,
`platform-env`, `playlist-filters`, `playlist-share`, `queue-engine`, `rbac`,
`recommendation-engine`, `release-links`, `search-engine`, `snow-physics`, `sources-config`,
`track-matcher`.

```bash
npx tsx --test lib/*.test.ts     # 88 tests
```

---

## `hooks/`, `electron/`, `scripts/`, `public/`

| File | Lines | Responsibility |
|---|---:|---|
| `hooks/use-pwa.ts` | 22 | Install prompt capture, standalone detection, online state |
| `hooks/use-mobile.ts` | 4 | Breakpoint hook |
| `electron/main.cjs` | 395 | Spawns the standalone server, window + tray + media keys, deep links, single instance |
| `electron/preload.cjs` | 7 | Minimal bridge |
| `scripts/prepare-android-web.mjs` | 55 | Strips `app/api` for static export, rewrites origins |
| `scripts/configure-android-project.mjs` | 131 | Patches the generated Android project (icons, permissions, name) |
| `scripts/prepare-app-icons.mjs` | 264 | Generates PNG/ICO icon sets from the SVG mark |
| `scripts/publish-wiki.sh` | 71 | Pushes `docs/wiki` to the GitHub wiki, rewriting links |
| `scripts/prepare-standalone-desktop.mjs` | 36 | Assembles `.next/standalone` + static assets for Electron |
| `public/sw.js` | — | App-shell cache, background playback message channel |
| `public/covers/*.webp` | — | Six 512 px procedural covers used as seeds |

---

## Dependency sketch

```mermaid
graph TD
  KovaApp["components/KovaApp"]
  Engine["lib/audio-engine"]
  Backend["lib/music-backend"]
  Queue["lib/queue-engine"]
  Rec["lib/recommendation-engine"]
  FB["lib/firebase"]
  RBAC["lib/rbac"]
  Sources["lib/sources-config"]
  Vault["lib/offline-vault"]
  Perf["lib/perf-profile"]
  Skins["lib/ui-skins"]
  Atmo["lib/atmosphere"]

  KovaApp --> Engine --> Backend
  KovaApp --> Queue
  KovaApp --> Rec
  KovaApp --> FB
  KovaApp --> RBAC
  KovaApp --> Atmo
  Engine --> Sources
  Engine --> Vault
  Engine --> Perf
  KovaApp --> Skins
  Perf --> Skins
```

`KovaApp` is the only module that imports *everything*; that is the cost of a shell architecture, and
the reason new logic must land in `lib/` with a test.

---

## Where to make common changes

| Goal | Touch |
|---|---|
| Add a nav section | `lib/types.ts` (`NavSection`), `components/Sidebar.tsx`, `KovaApp` render switch, new view component |
| Add an audio source | `lib/types.ts` (`AudioSourceId`), `lib/sources-config.ts`, `lib/audio-engine.ts` resolution chain, `AudioSourcesPanel` copy |
| Add a skin | `lib/ui-skins.ts` (registry), `app/skins.css` (token block), preview swatch in `AppearanceSettingsCard` |
| Add a performance switch | `lib/perf-settings.ts` (flags + attribute), `app/perf-layer.css` (selector), `PerformanceSettingsCard` row |
| Add an API route | `app/api/<name>/route.ts`, reuse `lib/music-backend` or `lib/server-auth`, add a row to [API Reference](API-Reference.md) |
| Change the home hero | `components/HomeHeroCard.tsx` + `lib/pixel-hero.ts` for the glyph bitmap |
