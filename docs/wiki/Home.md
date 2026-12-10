# KOVA Wiki

KOVA is a cross-platform music player built as a single Next.js application. This wiki is the map of
how it is put together: what each file owns, how a click becomes sound, where state lives, and which
invariants the code depends on.

> New here? Read **Architecture** first, then keep **Code Map** open beside the editor.

## The five-minute version

KOVA is one long-lived client shell (`KovaApp`) wrapped in a thin Next.js server. Almost every view is
a component inside that shell, not a route. The server exists only for the things a browser cannot do
by itself:

| Server does | Why it cannot be client-side |
|---|---|
| Sign third-party API calls | API keys, and origin-locked endpoints |
| Proxy audio bytes | CORS, hotlink protection, `Range` support |
| Verify Firebase sessions | Trusting a client claim of "I am an admin" is not auth |
| Send feedback mail | SMTP credentials |

Everything else — library, queue, EQ, lyrics, skins, offline vault — runs in the browser and survives
without a network.

## Map of the territory

```text
app/            routing, layout, 24 route handlers, global CSS
components/     47 React components: shell, views, panels, visualisers
lib/            31 domain modules: audio, backends, ranking, RBAC, settings
hooks/          PWA install, mobile detection
electron/       desktop shell
scripts/        build-time helpers for Android, desktop, icons
public/         icons, covers, service worker
docs/wiki/      this documentation
```

## Pages

| Page | Read it when you need |
|---|---|
| [Architecture](Architecture.md) | The layer boundaries and why they sit where they do |
| [Code Map](Code-Map.md) | A file-by-file inventory with responsibilities and exports |
| [Audio Pipeline](Audio-Pipeline.md) | How a track becomes a stream, and every fallback on the way |
| [State and Storage](State-and-Storage.md) | Who owns which state, every storage key, what syncs to the cloud |
| [Data Model](Data-Model.md) | `Track`, `Playlist`, `AudioSourcesState` and friends |
| [Theming and Skins](Theming-and-Skins.md) | Tokens, moods, seasons, the six skins, pre-paint scripts |
| [Performance](Performance.md) | Device tiers, the frame governor, measured budgets |
| [API Reference](API-Reference.md) | Every route handler: method, inputs, output, auth |
| [Development](Development.md) | Conventions, tests, and recipes for common changes |
| [Troubleshooting](Troubleshooting.md) | Symptom → cause → fix |

## Vocabulary

| Term | Meaning in this codebase |
|---|---|
| **Track** | A normalised song record (`lib/types.ts`). Everything downstream speaks this shape, regardless of source. |
| **Source** | A provider that can answer "give me audio for this track" — `jiosaavn`, `audius`, `invidious`, `piped`, `jamendo`, `youtube_music`, `saavn_mirror`. |
| **Addon** | A user-supplied server URL that joins the source chain like a built-in. |
| **Candidate** | One concrete playable option: a direct audio URL, or a YouTube video id. |
| **Resolution** | Turning a `Track` into candidates. Network-bound, cached, fallback-heavy. |
| **Vault** | IndexedDB blob store for offline audio (`lib/offline-vault.ts`). |
| **Skin** | A token set that repaints the app without touching layout (`lib/ui-skins.ts`). |
| **Tier** | `low` / `mid` / `high`, decided before first paint, that sets the rendering budget. |
| **Governor** | The shared frame scheduler that every decorative canvas runs through (`lib/perf-profile.ts`). |

## Ground rules

1. **Domain logic belongs in `lib/`.** If a component contains maths that could be unit tested, it is
   in the wrong place. `lib/*.test.ts` is the reason this matters.
2. **The shell knows about sequencing, not algorithms.** `KovaApp` decides *when* to resolve, queue,
   persist; `lib/` decides *how*.
3. **No silent fallbacks.** When audio resolution degrades, it says so — `activeSourceLabel` and the
   error channel exist so the UI can be honest.
4. **First paint is sacred.** Anything that would change appearance on load runs as an inline script
   before hydration: theme, skin, performance flags.
5. **Server code never leaks credentials.** Route handlers read `process.env`; components only ever see
   paths like `/api/...`.
