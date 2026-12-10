# Development

## Setup

```bash
git clone https://github.com/Jivaansh-Yadav/KOVA.git
cd KOVA
npm install
npm run dev            # http://localhost:3000
```

Node 20 or newer. `npm install` is enough for every feature that works offline; provider keys live in
`.env.local` (see `.env.example`).

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Next dev server with HMR |
| `npm run build` | Production build to `.next/`, standalone output |
| `npm run start` | Serve the production build on port 3000 |
| `npm run lint` | ESLint (flat config) |
| `npm run clean` | Clear the Next cache |
| `npx tsx --test lib/*.test.ts` | Unit suite — 88 tests, `node:test` |

### Tests

Tests are dependency-free by design: `node:test` + `node:assert/strict`, executed through `tsx`.

```bash
npx tsx --test lib/queue-engine.test.ts        # one file
npx tsx --test lib/*.test.ts                   # everything
npx tsx --test --watch lib/*.test.ts           # while refactoring
```

Rules for a new test file:

- Place it beside the module: `lib/thing.ts` → `lib/thing.test.ts`.
- Build fixtures from the real types — a `makeTrack()` helper, not a cast to `any`.
- Test the *decisions* (ordering, thresholds, dedupe), not the rendering.
- No network. If a function needs the network, the parsing half belongs in its own exported function.

## Conventions

### Component size

`KovaApp` is the exception, not the pattern. New views are their own component, lazily imported:

```tsx
const MyView = dynamic(() => import('./MyView').then((m) => m.MyView), { ssr: false });
```

### Formatting

- 2 spaces, single quotes, semicolons, trailing commas — as the existing files.
- Tailwind classes inline; no `@apply` for one-off styles.
- `cn()` from `lib/utils` when a class list is conditional.

### Naming

| Thing | Convention | Example |
|---|---|---|
| Storage key | `kova_<thing>_v<n>` | `kova_audio_sources_v1` |
| HTML attribute | `data-kova-<thing>` | `data-kova-skin`, `data-kova-fps` |
| CSS custom property | `--kova-<role>` | `--kova-signal`, `--skin-r-xl` |
| Context hook | `useXxx()` throwing outside provider | `usePerf()`, `useSkin()` |
| Pure logic module | verb-first exports | `buildPlaylistQueue`, `resolveFlags` |

### Comments

Explain *why*, and only where the code cannot. The existing comments are a good guide: they mark
non-obvious constraints ("a skin skips the inline mood tokens so the palette it owns is not overridden"),
not restatements of the line below.

## Recipes

### Add a view

1. `lib/types.ts` → extend `NavSection`.
2. `components/MyView.tsx` → presentational component taking props, never reading storage.
3. `components/Sidebar.tsx` → add to `EXPLORE_ITEMS` or `MORE_ITEMS`.
4. `components/KovaApp.tsx` → `dynamic()` import and a branch in the view switch.
5. Mobile: check `MobileBottomBar` — the four tabs are fixed, so a new section lives behind "More".

### Add an audio source

1. `lib/types.ts` → add to `AudioSourceId`.
2. `lib/sources-config.ts` → add a `DEFAULT_AUDIO_SOURCES` entry (name, subtitle, badge, enabled).
3. `lib/music-backend.ts` → implement the search/stream adapter and wire it into
   `resolveFullAudioCandidates()` at the right priority.
4. `app/api/full-audio/route.ts` → add the id to `ALLOWED_SOURCE_IDS`.
5. If it serves bytes from a new host, add that host to `app/api/audio-proxy/route.ts`.
6. `components/AudioSourcesPanel.tsx` → copy for the toggle.
7. Test: a fixture responding with a 30-second clip must be rejected.

### Add a skin

See [Theming and Skins → Adding a skin](Theming-and-Skins.md#6-adding-a-skin).

### Add a performance switch

1. `lib/perf-settings.ts` → add the key to `PerfFlags`, all three presets, `FLAG_KEYS`, and
   `applyFlagsToDocument` (one more `data-kova-*` attribute).
2. `app/perf-layer.css` → a rule keyed on that attribute.
3. `components/PerformanceSettingsCard.tsx` → a row in the switch list.
4. Make the consuming component read the flag rather than the tier.

### Add an API route

See [API Reference → Conventions](API-Reference.md#conventions-for-new-routes).

## Debugging

### Audio plays the wrong track / nothing plays

```js
// in the console — the engine is not global by default, so log from the callbacks
localStorage.removeItem('kova_last_playback_v1');
```

1. Check **Settings → Services**: a disabled source silently removes it from the chain.
2. Open the network panel and look at `/api/full-audio` — `verifiedFull: false` means the resolver
   genuinely found nothing, which is different from a playback failure.
3. `TrackSourceSwitcher` on the track: switching to `next_match` shows whether an alternative exists.
4. `localStorage` key `kova_audio_sources_v1` holds the order; a stale addon URL can hang the chain.

### The UI is slow but the device is fast

- Check `document.documentElement.dataset.kovaPerf` — `low` forces static visualisers and no WebGL.
- Check `kova_perf_settings_v1`: a leftover "custom" with everything off looks like a bug to the user.
- A new visualiser that bypasses `startFrameLoop` will not respond to either switch.

### Hydration mismatch warnings

Almost always a value read from `localStorage` during render. Move it into an effect gated on the
provider's `hydrated` flag, or into a pre-paint script if it affects appearance.

### Skin changes do nothing in one component

That component is using a literal colour or `backdrop-blur` outside a `[class*='backdrop-blur']`
descendant. Move it onto a token. See the specificity note in
[Theming and Skins](Theming-and-Skins.md#what-appskinscss-actually-overrides).

### Build fails only in CI

`KOVA_MOBILE_EXPORT=1` changes the build to a static export: no route handlers, no dynamic server code,
`trailingSlash: true`. Anything importing `next/server` on the client path will fail there and not
locally.

## Release checklist

1. `npm run build` — no new warnings, route chunk not regressed.
2. `npx tsx --test lib/*.test.ts` — 77/77.
3. Manual pass: play a track end-to-end, skip mid-resolution, toggle power saving, switch a skin,
   reload (no flash), go offline and replay a cached track.
4. Bump the version if the tag will trigger `.github/workflows/build-executables.yml`.
