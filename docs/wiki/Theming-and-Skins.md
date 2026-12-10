# Theming and Skins

KOVA has three independent appearance systems that stack in a fixed order:

```text
tokens (globals.css)  →  mood palette (inline vars)  →  skin (tokens + overrides)  →  performance flags
        ↑                        ↑                              ↑                            ↑
   always defined        per mood + theme            per skin + forced mode          per settings
```

Every layer writes to `<html>`, which is why a change can apply without re-rendering React.

## 1. Tokens

`app/globals.css` defines the palette twice — once under `:root` (light) and once under `.dark`:

| Token | Role |
|---|---|
| `--kova-bg` | Page background |
| `--kova-surface`, `--kova-surface-alt` | Cards and nested surfaces |
| `--kova-glass`, `--kova-glass-strong`, `--kova-glass-panel`, `--kova-glass-deck` | Frosted layers, lightest → most opaque |
| `--kova-glass-border`, `--kova-glass-border-hover` | Hairlines around glass |
| `--kova-line` | Dividers |
| `--kova-text`, `--kova-muted` | Foreground |
| `--kova-signal`, `--kova-signal-text`, `--kova-on-signal` | Accent, accent-as-text, text-on-accent |
| `--kova-glow-a`, `--kova-glow-b` | Two ambient glows used by backdrops |

Components must use `var(--kova-*)`, never a literal colour. That single rule is what makes a new skin
cheap: if a component hardcodes `#121212`, the skin will not reach it.

## 2. Mood palette

A mood is a semantic recolouring — "chill" is cooler and softer than "energetic" — independent of
light/dark. `lib/atmosphere.ts` defines `MOOD_THEMES` with a `light` and `dark` payload per mood:

| Mood | Character |
|---|---|
| `studio` | Neutral, the default identity |
| `chill` | Cool blues, low contrast |
| `focus` | Desaturated, minimal accent |
| `energetic` | Warm, high contrast |
| `melancholy` | Muted violets |
| `euphoria` | Saturated dual-accent |

`getMoodCssTokens(id, theme)` returns the eleven custom properties listed in
`MOOD_TOKEN_NAMES` (in `KovaApp.tsx`), and the shell writes them as **inline styles** on
`document.documentElement`. This matters for skins: a skin owns the palette, so the shell must remove
those inline properties (`root.style.removeProperty(...)`) while a skin is active — otherwise the mood
would silently win over the skin.

## 3. Seasons

`SEASONS` drives decoration, not colour:

| Season | Label | Effect |
|---|---|---|
| `winter` | Winter Frost | Crystalline snowfall, frost structures, snow piling physics on UI surfaces |
| `spring` | Spring Blossom | Drifting sakura petals, botanical crests |
| `summer` | Summer Solstice | Fireflies, prism rays, warm solar horizon |
| `autumn` | Autumn Leaves | 3D maple and oak leaves tumbling under an amber canopy |

Snow piling is winter-only (`hasWinterSnow()`), which is why `SnowPilePhysicsCanvas` is gated on the
season rather than on the presence of the WebGL scene.

`SeasonMode` is `auto | winter | spring | summer | autumn | none`, resolved by
`resolveActiveSeason(detectSeasonForDate())`. The WebGL scene (`ThreeSeasonalScene`, ~724 lines) is
lazy-loaded and **never mounts on a low tier** unless the user has explicitly chosen "Full effects".

## 4. Skins

A skin is a `SkinDef` plus a CSS block. It re-tokens the app and then adjusts the handful of things
tokens cannot express: corner radius, depth, blur, and display typography.

| Id | Name | Mode | Shape | Accent |
|---|---|---|---|---|
| `xeno` | Xeno | follows theme | glass | `#ff6b35` |
| `spotify` | Spotify | forced dark | pill | `#1ed760` |
| `ytmusic` | YouTube Music | forced dark | round | `#ff0000` |
| `applemusic` | Apple Music | forced light | round | `#fa2d48` |
| `soundcloud` | SoundCloud | forced light | square | `#ff5500` |
| `tidal` | TIDAL | forced dark | sharp | `#00c8ff` |

### What `app/skins.css` actually overrides

| Concern | Implementation |
|---|---|
| Radius ladder | `--skin-r-3xl/2xl/xl/lg`, consumed by `.rounded-*` overrides so Tailwind classes keep working |
| Depth | `[class*='shadow-']` neutralised except Apple Music |
| Blur | `[class*='backdrop-blur']` → `backdrop-filter: none` except Apple Music |
| Buttons | `button.rounded-full` squared for TIDAL and SoundCloud, pills for Spotify |
| Type | `.font-doto` swapped for the skin's display face |
| Hero | `.kova-hero-art`, `.kova-hero-pixel`, `.kova-ice-crystal` hidden; `.kova-skin-heading` text greeting shown |
| Ambient | `.kova-ambient` gradient owned per skin |

> **Specificity note.** Shared non-Xeno rules live under
> `html[data-kova-skin]:not([data-kova-skin='xeno'])`. That selector is *more* specific than
> `html[data-kova-skin='spotify']`, so per-skin blocks must repeat the full selector or their values
> lose. This bug (skin radius ignoring its own token) is documented here so it is not reintroduced.

### Forced modes and the saved preference

Three skins only exist in one colour mode. Rather than ignoring the toggle, they:

1. pin the `.dark` class via `applySkin()` and the pre-paint script;
2. report `forcedMode` through `SkinProvider` so the UI **disables** the toggle with a "Locked to dark"
   label;
3. **never write** the forced mode into `kova_theme_v2`.

When the user returns to Xeno, `applySkin()` re-reads `kova_theme_v2` and restores their own choice.
This is the invariant to preserve: *a skin may change what you see, never what you chose.*

## 5. Pre-paint scripts

Order in `app/layout.tsx` — each in its own `try` so one corrupt value cannot cascade:

```html
<script>PERF_BOOTSTRAP_SCRIPT</script>   <!-- attributes for perf flags -->
<script>theme script</script>             <!-- .dark from kova_theme_v2 -->
<script>SKIN_BOOTSTRAP_SCRIPT</script>    <!-- data-kova-skin; may override .dark -->
```

The skin script is last by design. It duplicates the force-mode table inline instead of importing it,
because it must run before any module evaluates.

## 6. Adding a skin

1. Add an entry to `SKINS` in `lib/ui-skins.ts` — `id`, `name`, `blurb`, `swatch`, optional
   `forceMode`, `shape`.
2. Add the id to the two arrays inside `SKIN_BOOTSTRAP_SCRIPT` (`ids`, and `forced` if it pins a mode).
3. Add `html[data-kova-skin='<id>']` in `app/skins.css`: the token block, then the radius ladder,
   blur and button overrides. Copy the Spotify block as a template.
4. Check the picker: `AppearanceSettingsCard` renders a `SkinPreview` from the swatch, so no component
   work is needed.
5. Verify at 390 px and 1440 px: Home, Discover, Library, Stats, Settings — and confirm the theme
   toggle shows the lock state when the skin forces a mode.

## 7. Performance flags (they are theming too)

`app/perf-layer.css` is keyed on attributes rather than classes, so toggling costs a style recalc and
nothing else:

| Attribute | Removes |
|---|---|
| `data-kova-motion="off"` | Transitions and keyframes |
| `data-kova-blur="off"` | All `backdrop-filter` |
| `data-kova-bgfx="off"` | Ambient gradients and seasonal layers |
| `data-kova-vis="off"` | Visualiser canvases (they freeze on one static frame) |
| `data-kova-shadow="off"` | Box shadows |
| `data-kova-fps="30"` | Half the animation budget via the frame governor |

Because these are attribute selectors, they compose with skins without either system needing to know
about the other.
