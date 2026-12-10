# Architecture

## Shape of the system

KOVA is a **single-page client shell inside a Next.js app**. There is exactly one route that matters
for the product (`/`), and it renders `KovaApp`. Two smaller routes exist for role-gated surfaces
(`/admin`, `/lounge`) that are deliberately *outside* the shell so they can be loaded without booting
the player.

```mermaid
flowchart LR
  subgraph Layers
    direction TB
    R["app/ — routing & route handlers"]
    C["components/ — presentation & interaction"]
    L["lib/ — domain logic"]
    D["device APIs — Web Audio, IndexedDB, Media Session"]
  end
  R --> C --> L --> D
```

The arrows only go one way. `lib/` never imports a component; components never import a route
handler; routes import `lib/` for shared validation only.

## Layer boundaries

### 1. `app/` — edge of the system

- `layout.tsx` mounts providers (`PerfProvider`, `SkinProvider`), fonts, and the three pre-paint
  scripts that decide theme, skin and performance flags before the first pixel.
- `page.tsx` is four lines: an `ErrorBoundary` around `KovaApp`. All navigation after that is
  component state, not history — KOVA is an app, not a site.
- `api/**/route.ts` — 25 handlers. They are stateless: no session store, no cache of their own beyond
  in-process memoisation. Each one either calls a third-party API or verifies a Firebase token.

### 2. `components/` — the shell and its views

`KovaApp` (≈4.5k lines) is the orchestrator. It owns:

- navigation state (`activeNav`, selected artist / album / playlist)
- library state (tracks, playlists, likes, listening events)
- playback state (queue, index, shuffle, repeat, volume, position)
- device settings (quality, EQ, sources, theme, skin, performance)
- all side effects that sequence the above (fetch → normalise → play → persist)

Every other component is either **presentational** (given props, renders, calls callbacks) or a
**panel** that manages one domain's UI (harvest, cloud sync, settings). Secondary views are
`next/dynamic` imports so the home route does not carry them.

### 3. `lib/` — domain logic

Nine clusters, each independently testable:

| Cluster | Modules |
|---|---|
| Audio | `audio-engine`, `music-backend`, `sources-config`, `offline-vault`, `background-daemon` |
| Queue and taste | `queue-engine`, `recommendation-engine`, `infinite-mix` |
| Discovery | `search-engine`, `track-matcher`, `discover-analytics`, `discover-rankings` |
| Library | `playlist-filters`, `playlist-share`, `audio-utils`, `lyrics-engine` |
| Presentation | `atmosphere`, `ui-skins`, `perf-profile`, `perf-settings` |
| Identity | `firebase`, `server-auth`, `rbac` |
| Platform | `api-url`, `feedback`, `types` |

### 4. Device APIs

Only `lib/` touches them, and only behind a guard (`typeof window !== 'undefined'`):

- **Web Audio** — `AnalyserNode` for spectrum, `BiquadFilterNode` chain for the 5-band EQ.
- **IndexedDB** — the offline vault (`kova-vault` database).
- **Media Session** — lock screen metadata and hardware keys.
- **Service worker** — app shell cache and background playback signalling.

## Two runtimes, one codebase

| | Web / PWA | Electron desktop | Android (Capacitor) |
|---|---|---|---|
| Build | `next build` → standalone | same + electron-builder | `KOVA_MOBILE_EXPORT=1` → static export |
| API origin | same origin (`/api/*`) | local server spawned by `electron/main.cjs` | remote origin from `NEXT_PUBLIC_KOVA_API_ORIGIN` |
| Audio | `HTMLAudioElement` + YouTube IFrame | same | same, with the YouTube player hosted in a hidden node |
| Offline | service worker + vault | vault | vault |

`lib/api-url.ts` is the seam: `resolveApiUrl('/api/x')` returns `/api/x` on web and
`https://origin/api/x` on a static build. Anything that fetches must go through it.

## Boot sequence

```mermaid
sequenceDiagram
  participant HTML
  participant Scripts as Inline scripts
  participant React
  participant App as KovaApp
  participant API

  HTML->>Scripts: perf bootstrap → data-kova-perf + flag attributes
  Scripts->>Scripts: theme bootstrap → .dark class from localStorage
  Scripts->>Scripts: skin bootstrap → data-kova-skin (wins over theme)
  HTML->>React: hydrate
  React->>App: mount, read localStorage (queue, likes, settings)
  App->>API: catalog + home hub
  App->>App: restore last playback (paused)
```

Why three scripts and not one: they fail independently. A corrupt skin value must not stop the theme
from applying, and neither must block the performance flags — each is wrapped in its own `try`.

## Failure containment

- `ErrorBoundary` wraps the shell; a crash in a view keeps the chrome alive and offers a reset.
- `KovaAudioEngine` keeps an **attempt id** and a **load sequence** so a slow resolution for track A
  can never clobber track B. Stale callbacks are compared against `loadSeq` before touching state.
- A single active engine registry means opening a second player instance silences the first — the
  fix for a double-audio bug that only reproduced with the floating widget open.
- Route handlers return typed error bodies (`{ error, detail? }`) with a status code, never an HTML
  error page, because the client parses JSON unconditionally.

## Trade-offs taken on purpose

| Decision | Cost | Benefit |
|---|---|---|
| One large shell instead of a router | `KovaApp` is the hardest file to navigate | Playback, queue and UI never remount, so audio survives every navigation |
| Client-side resolution | Duplicate work if two tabs resolve the same track | Third-party API keys never leave the server, and the client can try sources in any order |
| Token-driven skins | Every new component must use tokens, not literals | A new skin is CSS, not a fork |
| Pre-paint scripts | Three blocking inline scripts | No flash of wrong theme, skin or performance profile |
| `node:test` without a runner dep | No watch mode, no coverage tooling | Tests run on any machine with Node, zero install |
