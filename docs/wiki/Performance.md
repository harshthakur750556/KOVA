# Performance

KOVA targets phones and laptops that are several years old. The approach is not "make it fast on a
fast machine" — it is **decide the budget before the first paint, then spend it deliberately**.

Two systems cooperate:

- **The device tier** (`lib/perf-profile.ts`) — an automatic, pre-paint guess at what this machine can
  afford: `low`, `mid` or `high`.
- **The power settings** (`lib/perf-settings.ts`) — what the user asked for, which always wins.

Their intersection is written to `<html>` as attributes, and CSS plus the frame governor read those
attributes. No component needs to ask "am I low-end?" and branch.

## 1. Device tier

`detectPerfTier()` runs once, synchronously, before first paint. It scores:

| Signal | Contribution |
|---|---|
| `prefers-reduced-motion: reduce` | immediate `low` |
| `navigator.connection.saveData` | immediate `low` |
| effective type `slow-2g` / `2g` | immediate `low` |
| `deviceMemory` ≤ 2 / ≤ 4 / ≤ 8 GB | +3 / +2 / +1 |
| `hardwareConcurrency` ≤ 2 / ≤ 4 / ≤ 6 | +3 / +2 / +1 |
| viewport width ≤ 480 px | +1 |

`score ≥ 4` → `low`, `≥ 2` → `mid`, otherwise `high`. The result is applied as
`<html data-kova-perf="low|mid|high">`.

Guessing before paint is essential: mounting a WebGL canvas and *then* deciding to remove it costs more
than never mounting it.

## 2. Power settings

`Settings → Performance & Power` is modelled on Telegram's power-saving sheet: a preset decides the
whole batch, and any manual change flips the preset to **Custom**.

| Preset | reduceMotion | blur | backgroundFx | visualizers | shadows | capFps |
|---|---|---|---|---|---|---|
| Full effects | off | on | on | on | on | off |
| Auto | follows tier: `high` → full, `mid` → balanced, `low` → saver | | | | | |
| Power saving | on | off | off | off | off | on |

Flags are written as `data-kova-motion|blur|bgfx|vis|shadow|fps` on `<html>`, which
`app/perf-layer.css` consumes:

| Attribute | Effect |
|---|---|
| `data-kova-motion="off"` | `animation`/`transition` → none, Motion configured with `reducedMotion: "always"` |
| `data-kova-blur="off"` | `backdrop-filter: none` everywhere — the single biggest compositor win |
| `data-kova-bgfx="off"` | Ambient gradients and the seasonal WebGL layer unmount |
| `data-kova-vis="off"` | Visualisers stop animating and paint **one static frame** (no layout shift) |
| `data-kova-shadow="off"` | `box-shadow: none`; focus rings are explicitly preserved |
| `data-kova-fps="30"` | Frame governor halves the budget |

Honouring "off" without removing elements was a deliberate choice: a vanishing meter reflows the hero
and looks like a bug. The visualisers instead fill an idle envelope, which reads as "paused" rather
than "broken".

## 3. The frame governor

Every decorative canvas in the app runs through `startFrameLoop()`:

```ts
const handle = startFrameLoop({
  fps: isLowEnd() ? 30 : 60,     // or 30/60 from settings
  element: canvasRef.current,
  onFrame: (now, dt) => draw(dt),
});
// ...
handle.stop();
```

Guarantees it provides, which ad-hoc `requestAnimationFrame` loops kept failing:

| Guarantee | Mechanism |
|---|---|
| No work in a hidden tab | `visibilitychange` stops scheduling and restarts on return |
| No work off screen | `IntersectionObserver` with a 120 px root margin |
| Frame cap | Skips scheduling until `now - last >= 1000 / fps` |
| Bounded delta | `dt` clamped to `[0.001, 0.1]` s so a stalled tab cannot teleport the animation |
| Single owner | One loop per canvas, disposed with the component |

Effective rates by surface:

| Surface | Playing | Paused / idle | Low tier |
|---|---|---|---|
| Spectrum ribbon | 30 fps | ~10 fps | static frame |
| Hero waveform | 30 fps | 9 fps | static frame |
| Square-wave backdrop | ~36 fps | ~12 fps | static frame |
| Studio waveform (player sheet) | 60 fps | ~10 fps | static frame |
| Transport deck meter | 9 fps | frozen | hidden tab stops sampling |
| three.js season | 30 fps | 30 fps | not mounted |

## 4. What was actually slow

Measured on a 2-core, 4 GB sandbox profile. Each row was a real defect, not a theory.

| Problem | Cause | Fix | Result |
|---|---|---|---|
| Six long tasks over an 8 s idle window (563 ms) | 140 kB of three.js runtime parsing at startup | Lazy-load the seasonal scene after idle, never on low tier | 6 → **0** long tasks |
| ~4 re-renders/second forever | Playback ticker pushed three `setState`s every 260 ms into a 4.5k-line tree | One clock update/second, spectrum only on demand, nothing while hidden | 240 → **476** frames delivered per 8 s |
| Heap grew 16 MB per 8 s | `getSpectrumLevels()` allocated a new array every frame | Reused `freqBins` buffer + scratch output array | +16.0 MB → **−1.8 MB** |
| 4.2 MB of cover art | 1024 px JPEGs | 512 px WebP | 4.2 MB → **101 kB** |
| 590 kB first-load JS on `/` | Every view and lucide/motion barrel imports in one chunk | `next/dynamic` for secondary views, `optimizePackageImports` | 590 → **423 kB** (418 kB before the admin/lounge rework) |
| Style thrash in the hero | `getComputedStyle` read every animation frame | Throttled to one read per 800 ms | removed from the profile |

## 5. Budget rules for new code

1. **Never read layout/style in a frame.** `getBoundingClientRect`, `getComputedStyle`, `offsetWidth` —
   cache them, or read on resize.
2. **Never allocate per frame.** Reuse buffers. A `.map()` inside `onFrame` is a leak with extra steps.
3. **Route every canvas through `startFrameLoop`.** If it needs 60 fps, say so explicitly.
4. **Lazy-load anything above 40 kB** with `next/dynamic` and `{ ssr: false }`, and keep it out of the
   initial route chunk.
5. **Respect the flags.** A new visual effect must be gated on `backgroundFx` or `visualizers`; a new
   shadow must come from a token so `shadows: false` can reach it.
6. **Do the expensive thing after idle.** `requestIdleCallback` / `setTimeout(…, 0)` for decorative
   prefetch, never in an effect body.

## 6. Measuring before and after

```bash
npm run build && npm run start
```

Then, in the browser console, the smallest useful harness:

```js
const obs = new PerformanceObserver((l) => console.log('longtask', l.getEntries().map((e) => e.duration)));
obs.observe({ entryTypes: ['longtask'] });
let frames = 0;
const t0 = performance.now();
const tick = () => { frames++; if (performance.now() - t0 < 8000) requestAnimationFrame(tick); else console.log('fps', frames / 8); };
requestAnimationFrame(tick);
```

Compare with the power panel on "Auto" versus "Power saving": on a low tier the difference should be
invisible except where the user asked for it — that is the point of the static-frame compromise.
