'use client';

import React, { useEffect, useRef } from 'react';
import type { AudioWaveFrame } from '@/lib/audio-wave';
import type { ThemeMode } from '@/lib/types';
import { computeSmoothFactor, createFrameStepDownGuard } from '@/lib/motion-tier';
import {
  clamp,
  computeNearForelegPose,
  computeNekoPose,
  getNekoPalette,
  getNextSceneMarker,
  mix,
  NEKO_HEIGHT,
  NEKO_WIDTH,
  shouldDrawNearHindleg,
  type NekoCatState,
  type NekoPalette,
  type NekoPose,
} from '@/lib/neko-cat';

interface NekoHeroCatProps {
  theme: ThemeMode;
  catState: NekoCatState;
  getWaveFrame?: (bars?: number) => AudioWaveFrame;
}

const { sin, cos, PI, abs, max, round: R, sqrt } = Math;

export const NekoHeroCat = React.memo(function NekoHeroCat({
  theme,
  catState,
  getWaveFrame,
}: NekoHeroCatProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const buttonRef = useRef<HTMLButtonElement | null>(null);
  const themeRef = useRef<ThemeMode>(theme);
  const stateRef = useRef<NekoCatState>(catState);
  const getWaveFrameRef = useRef(getWaveFrame);
  const manualStartRef = useRef<number | null>(null);
  const manualUntilRef = useRef<number>(0);

  useEffect(() => {
    themeRef.current = theme;
  }, [theme]);
  useEffect(() => {
    stateRef.current = catState;
  }, [catState]);
  useEffect(() => {
    getWaveFrameRef.current = getWaveFrame;
  }, [getWaveFrame]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const screen = canvas.getContext('2d');
    if (!screen) return;

    const layer = document.createElement('canvas');
    const mask = document.createElement('canvas');
    const spriteCanvas = document.createElement('canvas');
    const rotatedCanvas = document.createElement('canvas');

    layer.width = mask.width = NEKO_WIDTH;
    layer.height = mask.height = NEKO_HEIGHT;
    spriteCanvas.width = spriteCanvas.height = 96;
    rotatedCanvas.width = rotatedCanvas.height = 96;

    const catCtx = layer.getContext('2d');
    const mc = mask.getContext('2d');
    const spriteCtx = spriteCanvas.getContext('2d', { willReadFrequently: true });
    const rotatedCtx = rotatedCanvas.getContext('2d');
    if (!catCtx || !mc || !spriteCtx || !rotatedCtx) return;

    const rotatedFrame = rotatedCtx.createImageData(96, 96);
    const rotatedPixels = new Uint32Array(rotatedFrame.data.buffer);
    const rotatedAlphaBytes = rotatedFrame.data;

    [screen, catCtx, mc, spriteCtx, rotatedCtx].forEach((ctx) => {
      ctx.imageSmoothingEnabled = false;
    });

    // Honor reduced-motion preference only; otherwise run fluid 60 FPS with graceful lag step-down
    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);

    const stepGuard = createFrameStepDownGuard({
      slowThresholdMs: 30,
      consecutiveLimit: 24,
      initialLite: prefersReducedMotion,
    });

    let c: CanvasRenderingContext2D = screen;
    let p: NekoPalette = getNekoPalette(themeRef.current === 'light');
    let day = themeRef.current === 'light';
    let gazeX = 0;
    let gazeY = 0;
    let pointerOffsetX = 0;
    let pointerOffsetY = 0;
    const startOrigin = performance.now();
    let lastDraw = 0;
    let lastRenderNow = startOrigin;
    let tailPhase = 0;
    let rafId = 0;

    // Cache key for nearest-neighbor head rotation so identical poses skip getImageData completely
    let lastHeadCacheKey = '';
    let lastHeadUsedRotation = false;

    // Smoothly interpolated pose envelope (zero pops between look / groom / play / stretch / yawn / sleep)
    let smoothUp = stateRef.current === 'playing' ? 1 : 0;
    let smoothPlay = stateRef.current === 'playing' ? 1 : 0;
    let smoothSleep = 0;
    let smoothYawn = 0;
    let smoothStretch = 0;
    let smoothMeow = 0;
    let smoothGroom = 0;
    let smoothLook = stateRef.current === 'idle' ? 1 : 0;
    let smoothReach = 0;
    let smoothLift = 0;
    let smoothHx = 69;
    let smoothHy = stateRef.current === 'playing' ? 53 : 82;
    let smoothHip = stateRef.current === 'playing' ? 65 : 92;
    let smoothChest = stateRef.current === 'playing' ? 65 : 92;
    let smoothShoulder = 90;
    let smoothTurn = 0;
    let smoothAngle = 0;
    let smoothBallX = 28;
    let smoothBallY = 107;
    let smoothBallSquash = 0;
    let smoothEarL = 0;
    let smoothEarR = 0;
    let smoothWhisker = 0;
    let smoothTailSwing = 0;
    let smoothEyeBoost = 0;
    let smoothBeatPulse = 0;
    let initialized = false;

    // Subtle idle pointer gaze tracking so the resting cat notices the cursor
    const handlePointerMove = (e: PointerEvent) => {
      const btn = buttonRef.current;
      if (!btn) return;
      const r = btn.getBoundingClientRect();
      const cx = r.left + r.width * 0.34;
      const cy = r.top + r.height * 0.45;
      pointerOffsetX = clamp((e.clientX - cx) / 220, -1, 1);
      pointerOffsetY = clamp((e.clientY - cy) / 180, -1, 1);
    };
    window.addEventListener('pointermove', handlePointerMove, { passive: true });

    const rect = (x: number, y: number, w: number, h: number, color: string) => {
      if (w < 1 || h < 1) return;
      c.fillStyle = color;
      c.fillRect(R(x), R(y), R(w), R(h));
    };

    const oval = (x: number, y: number, w: number, h: number, color: string) => {
      const rw = R(w);
      const rh = R(h);
      if (rw < 1 || rh < 1) return;
      for (let i = -rh; i <= rh; i++) {
        const a = R(rw * sqrt(max(0, 1 - (i * i) / (rh * rh))));
        rect(x - a, y + i, a * 2 + 1, 1, color);
      }
    };

    const line = (x: number, y: number, X: number, Y: number, color: string, size = 1) => {
      const n = max(abs(X - x), abs(Y - y), 1);
      for (let i = 0; i <= n; i++) {
        rect(mix(x, X, i / n), mix(y, Y, i / n), size, size, color);
      }
    };

    const poly = (points: number[][], color: string) => {
      const ys = points.map((pt) => pt[1]);
      const yMin = Math.floor(Math.min(...ys));
      const yMax = Math.max(...ys);
      for (let y = yMin; y <= yMax; y++) {
        const xs: number[] = [];
        for (let i = 0; i < points.length; i++) {
          const [x1, y1] = points[i];
          const [x2, y2] = points[(i + 1) % points.length];
          if ((y1 <= y && y2 > y) || (y2 <= y && y1 > y)) {
            xs.push(x1 + ((y - y1) * (x2 - x1)) / (y2 - y1));
          }
        }
        xs.sort((a, b) => a - b);
        for (let i = 0; i + 1 < xs.length; i += 2) {
          rect(Math.ceil(xs[i]), y, Math.floor(xs[i + 1]) - Math.ceil(xs[i]) + 1, 1, color);
        }
      }
    };

    const local = (x: number, y: number, fn: () => void) => {
      c.save();
      c.translate(R(x), R(y));
      fn();
      c.restore();
    };

    const mirror = (side: number, fn: () => void) => {
      c.save();
      c.scale(side, 1);
      fn();
      c.restore();
    };

    const curve = (a: number[], b: number[], d: number[], e: number[], n = 20): number[][] => {
      const result: number[][] = [];
      for (let i = 0; i <= n; i++) {
        const u = i / n;
        const v = 1 - u;
        result.push([
          R(a[0] * v * v * v + 3 * b[0] * v * v * u + 3 * d[0] * v * u * u + e[0] * u * u * u),
          R(a[1] * v * v * v + 3 * b[1] * v * v * u + 3 * d[1] * v * u * u + e[1] * u * u * u),
        ]);
      }
      return result;
    };

    const strip = (points: number[][], w: number, color: string) => {
      points.forEach(([x, y]) => oval(x, y, w, w, color));
    };

    const drawGroundShadow = () => {
      screen.clearRect(0, 0, NEKO_WIDTH, NEKO_HEIGHT);
      c = screen;
      oval(112, 115, 66, 2, p.shadow);
    };

    /* MULTI-SEGMENT TRAVELLING-WAVE TAIL WHIP (ginger tabby rings + crisp white tip!) */
    const drawTail = (_t: number, s: NekoPose, front = false) => {
      const z = s.sleep;
      const u = s.up;
      const wp = s.tailWavePhase;
      const energyGain = 1 + s.energy * 0.95 + s.bass * 0.65;
      const baseAmp = (s.play > 0.2 ? 4.2 : z > 0.5 ? 1.8 : 3.2) * energyGain;

      // Progressive travelling phase lag: base -> mid -> white tip for silky whip motion
      const seg1 = sin(wp - 0.15) * baseAmp * 0.45;
      const seg2 = sin(wp - 1.15) * baseAmp * 1.15;
      const seg3 = sin(wp - 2.35) * baseAmp * 1.75;

      if (!front) {
        const a = [151, s.hip + 2];
        const b = [clamp(189 + seg1 - 12 * z, 152, 214), 87 - 27 * u + 4 * z];
        const dxTip = clamp(206 + seg2 - 30 * z, 154, 216);
        const exTip = clamp(176 + seg3 - 14 * z, 144, 215);
        const d = [dxTip, 143 - 110 * u - 23 * z];
        const e = [exTip, 132 - 105 * u - 33 * z];

        const points = curve(a, b, d, e, 54);
        // Shaded roasted-ginger under-thickness
        strip(points, 7, p.D);
        // Main marmalade ginger coat
        strip(points, 6, p.F);

        // Tabby cinnamon tail rings + crisp white tail tip (smooth transfer as tail wraps forward on sleep)
        points.forEach(([x, y], i) => {
          if (i >= 44 && z < 0.35) {
            oval(x, y, 6, 6, p.W);
            if (i >= 46 && i <= 51) rect(x - 2, y + 3, 4, 2, p.S);
          } else if ((i > 10 && i < 15) || (i > 22 && i < 27) || (i > 34 && i < 39)) {
            oval(x, y, 6, 6, p.M);
          }
        });

        // Sunlit apricot ridge highlights
        points.forEach(([x, y], i) => {
          if (i % 7 === 0 && i < 42) rect(x + 2, y - 3, 2, 2, p.H);
        });

        if (z < 0.35) {
          const [x, y] = points[54];
          rect(x - 3, y + 3, 6, 2, p.S);
        }
        return;
      }

      if (z < 0.24) return;

      const wrapProgress = clamp((z - 0.24) / 0.76, 0, 1);
      const root = [clamp(176 + seg3 - 14 * z, 144, 215), 132 - 33 * z];
      let points = curve(root, [169, 114], [136, 113], [113, 106], 42);
      points = points.slice(0, max(2, R(points.length * wrapProgress)));

      strip(points, 7, p.D);
      strip(points, 6, p.F);

      const tipBandStart = max(1, points.length - max(3, R(8 * wrapProgress)));
      points.forEach(([x, y], i) => {
        if (i >= tipBandStart) oval(x, y, 5, 5, p.W);
        else if (i % 12 < 4) oval(x, y, 5, 5, p.M);
      });
    };

    /* WHITE-SOCKED PAWS WITH CORAL-PINK TOE BEANS */
    const drawPaw = (x: number, y: number, far = false, raised = false, showBeans = false) => {
      local(x, y, () => {
        const color = far ? p.S : p.W;
        if (raised) {
          oval(0, 0, 8, 5, color);
          rect(-7, -2, 14, 5, color);
          rect(-6, 3, 12, 2, p.S);
          if (showBeans) {
            // Adorable visible coral-pink toe beans when raised to swat or groom!
            oval(-4, 0, 1.5, 1.5, p.G);
            oval(0, -1, 1.5, 1.5, p.G);
            oval(4, 0, 1.5, 1.5, p.G);
            oval(0, 2, 3, 1.5, p.G);
          } else {
            rect(-5, 0, 1, 3, p.D);
            rect(-1, 1, 1, 3, p.D);
            rect(3, 1, 1, 3, p.D);
          }
          rect(-4, -3, 5, 1, '#ffffff');
          return;
        }
        rect(-6, -5, 13, 3, color);
        rect(-8, -3, 17, 6, color);
        rect(-7, 3, 15, 2, p.S);
        rect(-4, 0, 1, 4, p.D);
        rect(2, 0, 1, 4, p.D);
        rect(-5, -1, 2, 1, p.S);
        rect(2, -1, 2, 1, p.S);
        rect(-5, -4, 6, 1, '#ffffff');
      });
    };

    /* COMPACT CURLED GROOMING MITTEN — tidy sideways fist held next to mouth/cheek while licking */
    const drawGroomingMitten = (x: number, y: number, showPinkPad = false) => {
      local(x, y, () => {
        oval(0, 0, 5.5, 4.5, p.W);
        rect(-5, -2, 10, 5, p.W);
        rect(-4, 3, 8, 2, p.S);
        // Glossy top knuckle & neat vertical toe divisions
        rect(-3, -4, 5, 1, '#ffffff');
        rect(-3, -1, 1, 3, p.D);
        rect(0, -1, 1, 3, p.D);
        rect(3, 0, 1, 2, p.D);
        if (showPinkPad) {
          oval(-1, 1, 2.2, 1.5, p.G);
        }
      });
    };

    /* TAPERED GINGER FORELEG WITH CINNAMON STRIPES & WHITE SOCK */
    const drawSegment = (
      x1: number,
      y1: number,
      r1: number,
      x2: number,
      y2: number,
      r2: number,
      color: string,
    ) => {
      const dx = x2 - x1;
      const dy = y2 - y1;
      const len = max(1, Math.hypot(dx, dy));
      const nx = -dy / len;
      const ny = dx / len;
      const mx = mix(x1, x2, 0.5);
      const my = mix(y1, y2, 0.5);
      const mr = mix(r1, r2, 0.5);
      const a = curve(
        [x1 + nx * r1, y1 + ny * r1],
        [mix(x1, mx, 0.5) + nx * r1, mix(y1, my, 0.5) + ny * mr],
        [mx + nx * mr, my + ny * mr],
        [x2 + nx * r2, y2 + ny * r2],
        14,
      );
      const b = curve(
        [x2 - nx * r2, y2 - ny * r2],
        [mx - nx * mr, my - ny * mr],
        [mix(x1, mx, 0.5) - nx * r1, mix(y1, my, 0.5) - ny * mr],
        [x1 - nx * r1, y1 - ny * r1],
        14,
      );
      poly([...a, ...b], color);
    };

    const drawForeleg = (s: NekoPose, far = false) => {
      if (far) {
        const sx = s.shoulder + 10;
        const sy = s.chest - 2;
        const px = mix(87, 102, s.up) - 10 * s.stretch;
        const py = 110;
        const ex = mix(sx, px, 0.5) + mix(6, 2, s.up);
        const ey = mix(sy, py, 0.5) - 2 * s.reach;

        drawSegment(sx, sy, 11, ex, ey, 7, p.D);
        drawSegment(ex, ey, 7, px, py, 5, p.D);
        oval(sx, sy, 11, 11, p.D);

        const wx = mix(ex, px, 0.42);
        const wy = mix(ey, py, 0.42);
        const sock = curve([wx, wy], [mix(wx, px, 0.4), mix(wy, py, 0.4)], [px, py - 2], [px, py], 12);
        strip(sock, 5, p.S);
        drawPaw(px, py, true, false, false);
        return;
      }

      // Unified single near foreleg (repose/play OR smoothly lifted to cheek for grooming)
      const fg = computeNearForelegPose(s);
      const elbowRadius = mix(7, 5.5, fg.groomBlend);
      drawSegment(fg.sx, fg.sy, 11, fg.ex, fg.ey, elbowRadius, p.F);
      oval(fg.sx, fg.sy, 11, 11, p.F);
      oval(fg.ex, fg.ey, elbowRadius, elbowRadius, p.F);

      if (fg.groomBlend < 0.25) {
        line(fg.sx - 5, fg.sy + 6, fg.sx + 2, fg.sy + 7, p.M, 2);
        const tx = mix(fg.sx, fg.ex, 0.65);
        const ty = mix(fg.sy, fg.ey, 0.65);
        line(tx - 4, ty, tx + 3, ty + 1, p.M, 2);
      }

      if (!fg.pawInFrontOfHead) {
        // Forearm + white sock stay behind head while grounded or batting yarn
        drawSegment(fg.ex, fg.ey, elbowRadius, fg.px, fg.py, 5, p.F);
        const wx = mix(fg.ex, fg.px, 0.42);
        const wy = mix(fg.ey, fg.py, 0.42);
        const sock = curve(
          [wx, wy],
          [mix(wx, fg.px, 0.4), mix(wy, fg.py, 0.4)],
          [fg.px, fg.py - 2],
          [fg.px, fg.py],
          12,
        );
        strip(sock, 5, p.W);
        drawPaw(fg.px, fg.py, false, fg.pawRaised, fg.showBeans);

        if (s.up > 0.6 && s.reach < 0.2 && fg.groomBlend < 0.1) {
          line(fg.ex + 6, fg.ey, fg.ex + 6, fg.ey + 4, p.D);
        }
      }
    };

    /* MONOTONIC TAPERED GROOMING FOREARM — continues from the unified near elbow cleanly in front of cheek */
    const drawGroomingForearm = (s: NekoPose) => {
      const fg = computeNearForelegPose(s);
      if (!fg.pawInFrontOfHead) return;

      const { ex, ey, px, py } = fg;
      const midX = mix(ex, px, 0.42);
      const midY = Math.max(ey, py) + 1;
      const wristX = mix(ex, px, 0.78);
      const wristY = mix(ey, py, 0.72) + 2;

      const arm = curve(
        [ex, ey],
        [midX, midY],
        [wristX, wristY],
        [px + 1, py + 2],
        16,
      );

      for (let i = 0; i < arm.length; i++) {
        const u = i / max(1, arm.length - 1);
        const r = mix(5.2, 3.8, u);
        oval(arm[i][0] + 1, arm[i][1] + 1, r, r, p.D);
      }

      for (let i = 0; i < arm.length; i++) {
        const u = i / max(1, arm.length - 1);
        const r = mix(5.0, 3.7, u);
        oval(arm[i][0], arm[i][1], r, r, u >= 0.45 ? p.W : p.F);
      }

      if (arm[6]) oval(arm[6][0], arm[6][1], 4, 2, p.M);

      const lickPhase = sin(s.groomPhase * PI * 2);
      drawGroomingMitten(px, py, lickPhase > 0.25);
    };

    /* HIND LEGS WITH WHITE SOCKS */
    const drawHindleg = (s: NekoPose, far = false) => {
      const x = far ? 154 : 136;
      const y = s.hip;
      const up = s.up;
      const px = far ? 157 + 4 * up : 137 - 6 * up;
      const py = 110;
      const kneeX = x - 9 - 5 * up;
      const kneeY = y + 13;
      const hockX = x + 6;
      const hockY = mix(105, 94, up);
      const color = far ? p.D : p.F;
      const reveal = far ? 1 : clamp(max(up, s.stretch) * 2.5, 0, 1);
      if (!far && reveal < 0.05) return;

      const outer = curve(
        [x - 14, y - 3],
        [kneeX - 7, kneeY],
        [kneeX - 5, kneeY + 7],
        [hockX - 7, hockY],
        14,
      );
      const lower = curve([hockX - 7, hockY], [hockX - 7, hockY + 4], [px - 6, py - 7], [px - 7, py], 10);
      const back = curve([px + 7, py], [hockX + 7, hockY], [x + 16, y + 9], [x + 12, y - 5], 16);

      poly([...outer, ...lower, ...back], color);
      if (!far) {
        line(x - 6, y + 6, x + 5, y + 10, p.M, 2);
        line(x - 4, y + 12, x + 6, y + 15, p.M, 2);
      }
      poly(
        [
          [px - 6, py - 9],
          [px + 6, py - 10],
          [px + 7, py + 2],
          [px - 7, py + 2],
        ],
        far ? p.S : p.W,
      );
      drawPaw(px, py, far);
    };

    /* LAYERED GINGER TABBY BODY — dorsal stripe, mackerel flank bars, white chest bib & belly */
    const drawBody = (s: NekoPose) => {
      const x = s.shoulder;
      const y = s.chest;
      const h = s.hip;

      const back = curve([x - 12, y - 13], [x + 12, y - 28], [130, h - 28], [152, h - 21], 24);
      const rump = curve([152, h - 21], [174, h - 15], [176, h + 14], [153, h + 20], 20);
      const belly = curve([153, h + 20], [129, h + 23], [105, y + 19], [x - 3, y + 20], 22);
      const neck = curve([x - 3, y + 20], [x - 22, y + 15], [x - 25, y - 5], [x - 12, y - 13], 16);

      poly([...back, ...rump, ...belly, ...neck], p.F);

      // Soft sunlit apricot rim + deep cinnamon dorsal spine ticks
      back.slice(3, 21).forEach(([bx, by], i) => {
        rect(bx, by + 1, 3, 2, i % 4 === 0 ? p.H : p.M);
      });

      // Warm cream-white chest bib & belly underside
      const chest = curve([x - 18, y - 1], [x - 13, y + 17], [109, y + 8], [124, y + 16], 16);
      const underside = curve([124, y + 16], [110, y + 23], [x + 1, y + 22], [x - 12, y + 15], 16);
      poly([...chest, ...underside], p.W);
      // Soft cream shadow edge along belly curve
      rect(x + 6, y + 19, 28, 2, p.S);

      // Rich layered mackerel tabby flank bars
      for (const i of [6, 11, 16, 20]) {
        const [a, b] = back[i];
        poly(
          [
            [a - 3, b + 2],
            [a + 3, b + 1],
            [a + 7, b + 8],
            [a + 6, b + 14],
            [a + 3, b + 10],
            [a, b + 6],
          ],
          p.M,
        );
      }

      // Warm roasted-ginger haunch volume shading
      oval(143, h + 2, 19, 18, p.haunchShade);
      oval(141, h + 4, 17, 16, p.F);
      const crease = curve([134, h - 7], [121, h - 2], [120, h + 11], [130, h + 16], 14);
      crease.forEach(([a, b]) => rect(a, b, 2, 2, p.D));

      line(151, h - 11, 159, h - 5, p.M, 3);
      line(155, h - 3, 162, h + 3, p.M, 2);

      // Fluffy tufted white chest fur patch
      poly(
        [
          [x - 8, y + 2],
          [x + 9, y + 6],
          [x + 5, y + 12],
          [x + 1, y + 10],
          [x - 4, y + 16],
          [x - 6, y + 10],
          [x - 11, y + 13],
        ],
        p.W,
      );

      // Connected ginger neck & rounded shoulder mass
      const sx = s.shoulder;
      const sy = s.chest;
      const hx = s.hx;
      const hy = s.hy;

      const upper = curve([hx + 6, hy - 12], [hx + 18, hy - 17], [sx + 1, sy - 19], [sx + 20, sy - 16], 18);
      const lower = curve([sx + 19, sy + 9], [sx + 6, sy + 17], [hx + 8, hy + 24], [hx - 3, hy + 13], 18);
      poly([...upper, ...lower], p.F);

      oval(sx + 2, sy - 1, 17, 17, p.F);

      // Crisp white throat bib blending up under chin
      poly(
        [
          [hx + 8, hy + 8],
          [hx + 20, hy + 9],
          [sx + 8, sy + 1],
          [sx + 11, sy + 6],
          [sx + 5, sy + 7],
          [sx + 8, sy + 12],
          [sx + 1, sy + 10],
          [sx - 4, sy + 15],
          [sx - 11, sy + 10],
          [hx + 3, hy + 13],
        ],
        p.W,
      );

      // Classic cinnamon tabby shoulder swirl
      line(sx + 9, sy - 13, sx + 15, sy - 8, p.M, 2);
      line(sx + 12, sy - 7, sx + 17, sy - 3, p.M, 2);
    };

    /* EARS — ginger exterior, coral-pink inner ear, crisp white inner tufts */
    const drawEar = (side: number, _t: number, s: NekoPose) => {
      mirror(side, () => {
        const far = side * s.turn > 0;
        const shrink = far ? abs(s.turn) * 5 : 0;
        const drop = R(s.sleep * 7 + s.yawn * 2);
        const twitch = R((side < 0 ? s.earTwitchLeft : s.earTwitchRight) * 4.5);
        const tip = 20 + twitch - shrink;

        // Crisp dark-espresso ear rim for clean contrast
        poly(
          [
            [6, -14],
            [tip - 3, -34 + drop],
            [tip + 2, -34 + drop],
            [26 - shrink, -13],
            [24 - shrink, -6],
          ],
          p.D,
        );
        // Warm marmalade ear shell
        poly(
          [
            [9, -15],
            [tip - 2, -31 + drop],
            [tip + 1, -31 + drop],
            [24 - shrink, -13],
            [21, -9],
          ],
          p.F,
        );
        // Cinnamon ear tip accent
        rect(tip - 1, -30 + drop, 2, 3, p.M);
        // Rosy coral-pink inner ear
        poly(
          [
            [14, -15],
            [tip, -26 + drop],
            [22 - shrink, -15],
            [19, -12],
          ],
          p.innerEar,
        );
        line(16, -16, tip, -22 + drop, p.T, 1);
        // Soft white ear fluff tufts
        rect(12, -15, 5, 2, p.W);
        rect(16, -13, 5, 2, p.W);
      });
    };

    /* WARM AMBER-HAZEL GLOSSY EYES (zero cold gray pixels!) */
    const drawEye = (x: number, y: number, wInput: number, s: NekoPose) => {
      const w = max(4, R(wInput));
      local(x, y, () => {
        const close = max(s.sleep, s.blink, s.yawn * 1.4, s.groom * 0.72);
        if (close > 0.65) {
          const direction = s.yawn > 0.2 ? -1 : 1;
          line(-w, -direction, -w + 2, direction, p.K, 2);
          rect(-w + 2, direction, w * 2 - 3, 2, p.K);
          line(w - 2, direction, w, -direction, p.K, 2);
          if (s.sleep > 0.5) rect(-w + 2, 4, w * 2 - 3, 1, p.S);
          return;
        }

        const baseH = s.play > 0.2 ? 7.6 + s.eyeBoost * 1.6 : 7;
        const h = max(3, R(baseH * (1 - close * 0.8)));
        const gx = R(clamp(gazeX, -1, 1));
        const gy = R(clamp(gazeY, -1, 1));

        oval(0, 0, w, h, p.K);
        if (h <= 3) {
          rect(-2, -1, 4, 1, p.W);
          return;
        }

        // Rich warm amber-hazel iris + deep espresso pupil
        oval(gx, gy + 1, max(2, w - 2), h - 2, p.eyeIris);
        oval(gx, gy - 1, max(2, w - 3), h - 2, p.eyeDeep);

        // Warm golden-amber lower rim gleam
        rect(-2 + gx, h - 2, 4, 1, p.eyeRim);
        rect(-1 + gx, h - 1, 2, 1, '#ffd996');

        // Crisp glossy catchlights
        rect(-3 + gx, -5 + gy, 3, 3, '#fffdf9');
        rect(-2 + gx, -6 + gy, 2, 2, '#fffdf9');
        rect(1 + gx, 1 + gy, 2, 2, '#fffdf9');
        rect(-2 + gx, 3 + gy, 1, 1, '#ffd28e');
      });
    };

    /* CORAL-PINK NOSE & WARM ROSY MOUTH (zero cold gray pixels!) */
    const drawMouth = (x: number, y: number, t: number, s: NekoPose) => {
      local(x, y, () => {
        const audioChirp = s.play > 0.2 && s.meow > 0.08 ? Math.min(0.22, s.meow * 0.85) : 0;
        const groomLick = s.groom > 0.45 ? max(0, sin(s.groomPhase * PI * 2)) * 0.22 : 0;
        const open = max(
          s.yawn,
          audioChirp,
          groomLick,
          s.yawn < 0.1 && s.play < 0.2 ? s.meow * max(0, sin(t * 5)) * 0.55 : 0,
        );

        // Soft cream whisker-pad cushions
        oval(-5, 3, 6, 4, p.S);
        oval(5, 3, 6, 4, p.S);

        // Cute coral-pink nose leather with espresso rim
        rect(-3, -1, 7, 2, p.K);
        rect(-2, 1, 5, 1, p.K);
        rect(-1, 2, 3, 1, p.K);
        rect(-2, -1, 5, 2, p.G);
        rect(-1, 1, 3, 1, p.innerEar);
        rect(-2, -1, 2, 1, '#ffd2cf'); // glossy pink nose highlight
        rect(0, 3, 1, 2, p.K);

        if (s.sleep > 0.55) {
          line(0, 4, -2, 6, p.K);
          rect(-5, 6, 4, 1, p.K);
          line(0, 4, 2, 6, p.K);
          rect(2, 6, 4, 1, p.K);
          rect(-2, 8, 5, 1, p.S);
          return;
        }

        if (open > 0.08) {
          const isSmallChirp = s.yawn < 0.15 && open <= 0.28;
          if (isSmallChirp) {
            rect(-2, 6, 5, 3, p.mouthInterior);
            rect(-1, 8, 3, 2, p.T);
            if (groomLick > 0.1) rect(0, 9, 2, 1, p.tongueLight);
          } else {
            const h = 4 + R(open * 11);
            const w = 4 + R(open * 4);

            oval(0, 6 + h / 2, w + 2, h / 2 + 3, p.W);
            oval(0, 6 + h / 2, w, h / 2 + 1, p.K);
            oval(0, 7 + h / 2, max(2, w - 2), max(1, h / 2 - 1), p.mouthInterior);

            if (open > 0.45) {
              // Tiny ivory fangs
              rect(-6, 6, 3, 2, p.W);
              rect(-5, 8, 2, 2, p.W);
              rect(-4, 10, 1, 1, p.W);
              rect(4, 6, 3, 2, p.W);
              rect(4, 8, 2, 2, p.W);
              rect(4, 10, 1, 1, p.W);
            }

            const ty = 6 + h - 4;
            oval(0, ty, 4, 3, p.T);
            rect(-3, ty - 1, 6, 1, p.tongueLight);
            rect(0, ty, 1, 2, p.tongueShade);
            rect(-2, ty + 2, 5, 1, p.tongueShade);
          }
        }

        line(0, 4, -2, 6, p.K);
        rect(-5, 6, 4, 1, p.K);
        line(-5, 6, -7, 4, p.K);

        line(0, 4, 2, 6, p.K);
        rect(2, 6, 4, 1, p.K);
        line(5, 6, 7, 4, p.K);

        if (open < 0.08) rect(-2, 8, 5, 1, p.S);
      });
    };

    /* HEAD — ginger tabby cap, classic forehead "M", white muzzle & blaze, crisp white whiskers */
    const drawHeadRaw = (t: number, s: NekoPose) => {
      local(s.hx, s.hy, () => {
        drawEar(-1, t, s);
        drawEar(1, t, s);

        const turn = s.turn;
        const amount = abs(turn);
        const center = R(turn * 7);

        let shape: number[][] = [
          [-17, -18],
          [-9, -21],
          [8, -21],
          [17, -18],
          [23, -12],
          [26, -4],
          [26, 1],
          [29, 5],
          [26, 7],
          [29, 10],
          [25, 11],
          [24, 14],
          [18, 17],
          [10, 19],
          [4, 21],
          [0, 20],
          [-5, 21],
          [-12, 19],
          [-20, 16],
          [-25, 13],
          [-27, 10],
          [-26, 8],
          [-29, 5],
          [-26, 1],
          [-25, -5],
          [-22, -13],
        ];
        shape = shape.map(([x, y]) => [R(x * (1 - 0.12 * amount)), y]);
        // Warm marmalade head base
        poly(shape, p.F);

        // Classic white muzzle, lower cheeks & chin blaze (ginger tabby with white patches!)
        poly(
          [
            [-23, 5],
            [-17, 1],
            [-8, -1],
            [center, -5],
            [9, -1],
            [18, 1],
            [24, 5],
            [25, 11],
            [22, 15],
            [12, 19],
            [0, 20],
            [-12, 19],
            [-22, 15],
            [-25, 11],
          ],
          p.W,
        );

        // Soft warm cream chin shading
        poly(
          [
            [-20, 15],
            [-11, 17],
            [0, 19],
            [11, 17],
            [20, 15],
            [13, 19],
            [5, 21],
            [0, 20],
            [-6, 21],
            [-13, 19],
          ],
          p.S,
        );

        // Fluffy orange forehead tufts
        poly(
          [
            [-8, -18],
            [-5, -24],
            [-1, -20],
            [2, -25],
            [6, -20],
            [9, -22],
            [10, -18],
          ],
          p.F,
        );
        rect(-4, -22, 2, 2, p.H);
        rect(2, -23, 2, 2, p.H);

        // Signature tabby forehead "M" marking in deep cinnamon
        rect(center - 6, -18, 2, 6, p.M);
        rect(center - 4, -15, 2, 3, p.M);
        rect(center - 1, -17, 2, 5, p.M);
        rect(center + 2, -15, 2, 3, p.M);
        rect(center + 4, -18, 2, 6, p.M);

        // Tabby cheek stripes (framing the white muzzle!)
        for (const side of [-1, 1]) {
          if (side * turn > 0.72) continue;
          const cx = R(center + side * 19 * (1 - 0.14 * amount));
          line(cx, 0, cx + side * 5, -1, p.M, 1);
          line(cx, 3, cx + side * 6, 4, p.M, 1);
        }

        // Expressive eyes
        for (const side of [-1, 1]) {
          const far = side * turn > 0;
          const eyeX = R(center + side * 10 * (1 - 0.25 * amount));
          const width = R(6 - (far ? 4.5 : 1) * amount);
          if (!(far && amount > 0.85)) {
            drawEye(eyeX, -1, width, s);
            rect(eyeX - 3, -10, 6, 1, p.D);
          }
        }

        // Crisp white tabby whiskers + ginger whisker dots
        const muzzle = R(turn * 13);
        for (const side of [-1, 1]) {
          if (side * turn > 0.7) continue;
          const base = muzzle + side * 10;
          const tip = side * (32 - amount * 4) + center;
          const wiggle = R(s.whiskerVib);

          line(base, 5, tip, 1 + wiggle, p.whiskerMain);
          line(base, 8, tip + side * 2, 8 + wiggle, p.whiskerMid);
          line(base, 11, tip, 16 + wiggle, p.whiskerMain);

          rect(base, 6, 1, 1, p.D);
          rect(base + side * 3, 8, 1, 1, p.D);
          rect(base, 10, 1, 1, p.D);
        }

        drawMouth(muzzle, 4, t, s);
      });
    };

    /* FAST NEAREST-NEIGHBOR PIXEL ROTATION WITH CACHE GUARD */
    const pixelRotate = (angle: number) => {
      const src = spriteCtx.getImageData(0, 0, 96, 96);
      const srcData = src.data;
      const pixels = new Uint32Array(srcData.buffer);
      const co = cos(angle);
      const si = sin(angle);

      rotatedPixels.fill(0);

      for (let Y = 0; Y < 96; Y++) {
        const dy = Y - 48;
        const rowOff = Y * 96;
        for (let X = 0; X < 96; X++) {
          const dx = X - 48;
          const sx = R(dx * co + dy * si) + 48;
          const sy = R(-dx * si + dy * co) + 48;
          if (sx < 0 || sy < 0 || sx >= 96 || sy >= 96) continue;
          const index = sy * 96 + sx;
          if (srcData[index * 4 + 3] > 127) {
            rotatedPixels[rowOff + X] = pixels[index];
            rotatedAlphaBytes[(rowOff + X) * 4 + 3] = 255;
          }
        }
      }

      rotatedCtx.putImageData(rotatedFrame, 0, 0);
    };

    const drawHead = (t: number, s: NekoPose) => {
      const target = c;
      const turn = clamp(s.turn, -0.75, 0.68);
      // Finer 36-step nearest-neighbor rotation for smoother 60 FPS head bob
      const angle = R(clamp(s.angle, -0.32, 0.2) * 36) / 36;
      const needsRotation = abs(angle) >= 0.015;
      const cacheKey = [
        R(turn * 24),
        R(angle * 36),
        R(s.blink * 10),
        R(s.yawn * 10),
        R(s.sleep * 10),
        R(s.groom * 10),
        R(sin(s.groomPhase * PI * 2) * 6),
        R(s.earTwitchLeft * 8),
        R(s.earTwitchRight * 8),
        R(s.whiskerVib * 4),
        R(gazeX * 2),
        R(gazeY * 2),
        R(s.meow * 10),
      ].join('|');

      if (cacheKey !== lastHeadCacheKey) {
        spriteCtx.setTransform(1, 0, 0, 1, 0, 0);
        spriteCtx.globalAlpha = 1;
        spriteCtx.globalCompositeOperation = 'source-over';
        spriteCtx.clearRect(0, 0, 96, 96);

        c = spriteCtx;
        drawHeadRaw(t, { ...s, hx: 48, hy: 48, angle: 0, turn });
        c = target;

        if (needsRotation) {
          pixelRotate(angle);
        }
        lastHeadUsedRotation = needsRotation;
        lastHeadCacheKey = cacheKey;
      }

      target.save();
      target.globalAlpha = 1;
      target.imageSmoothingEnabled = false;
      target.drawImage(lastHeadUsedRotation ? rotatedCanvas : spriteCanvas, R(s.hx) - 48, R(s.hy) - 48);
      target.restore();
    };

    /* COMPLEMENTARY TEAL YARN BALL WITH BOUNCE SQUASH & TRAILING CURL */
    const drawBall = (x: number, y: number, angle: number, squash = 0) => {
      local(x, y, () => {
        const sx = 1 + squash * 0.24;
        const sy = 1 - squash * 0.22;
        const yOff = squash * 2;
        const rx = max(5, R(8 * sx));
        const ry = max(5, R(8 * sy));

        // Trailing curly yarn thread behind rolling ball
        rect(rx, ry - 2 + yOff, 3, 1, p.ballOuter);
        rect(rx + 2, ry - 1 + yOff, 2, 1, p.ballShade);
        rect(rx + 4, ry - 2 + yOff, 2, 1, p.ballBody);

        oval(0, yOff, rx, ry, p.ballOuter);
        oval(0, yOff, rx - 1, ry - 1, p.ballBody);

        const co = cos(angle);
        const si = sin(angle);
        for (let j = -ry + 1; j <= ry - 1; j++) {
          for (let i = -rx + 1; i <= rx - 1; i++) {
            const ni = i / sx;
            const nj = j / sy;
            if (ni * ni + nj * nj > 42) continue;
            const u = ni * co + nj * si;
            const v = -ni * si + nj * co;
            if (abs(v - 2 * sin(u * 0.45)) < 0.85) rect(i, j + yOff, 1, 1, p.ballHighlight);
            else if (abs(u + 2 * sin(v * 0.5)) < 0.7) rect(i, j + yOff, 1, 1, p.ballShade);
          }
        }
        rect(-4, -5 + yOff, 3, 2, p.ballHighlight);
        rect(-5, -4 + yOff, 2, 2, p.ballHighlight);
      });
    };

    const drawSleepLetters = (t: number, sleep: number) => {
      for (let i = 0; i < 3; i++) {
        const u = (t * 0.3 + i / 3) % 1;
        const x = R(79 + u * 28);
        const y = R(64 - u * 35);
        const a = 3 + R(u * 4);
        c.globalAlpha = sin(u * PI) * sleep;
        rect(x, y, a, 1, p.noteColor);
        line(x + a - 1, y, x, y + a - 1, p.noteColor);
        rect(x, y + a - 1, a, 1, p.noteColor);
        c.globalAlpha = 1;
      }
    };

    const drawMusicNotes = (t: number, play: number, energy: number, beatPulse: number) => {
      const intensity = clamp(0.38 + energy * 0.62, 0, 1);
      const count = energy > 0.48 ? 3 : 2;
      for (let i = 0; i < count; i++) {
        const u = (t * (0.44 + energy * 0.22) + i / count) % 1;
        const sway = sin(u * PI * 2 + i * 1.7) * 5;
        const x = R(84 + i * 10 + u * 18 + sway);
        const y = R(46 - u * 28 - beatPulse * 1.8);
        const alpha = sin(u * PI) * play * intensity * 0.9;
        if (alpha < 0.08) continue;
        c.globalAlpha = alpha;
        if (i % 2 === 0) {
          rect(x, y + 4, 3, 2, p.noteColor);
          rect(x + 2, y, 1, 5, p.noteColor);
          rect(x + 3, y + 1, 2, 1, p.noteColor);
          rect(x + 4, y + 2, 1, 1, p.noteColor);
        } else {
          rect(x, y + 5, 2, 2, p.noteColor);
          rect(x + 5, y + 4, 2, 2, p.noteColor);
          rect(x + 1, y + 1, 1, 5, p.noteColor);
          rect(x + 6, y, 1, 5, p.noteColor);
          rect(x + 1, y + 1, 6, 1, p.noteColor);
        }
        c.globalAlpha = 1;
      }
    };

    /* CRISP 1PX DARK-ESPRESSO EXTERNAL SILHOUETTE OUTLINE */
    const composite = () => {
      screen.save();
      screen.globalAlpha = 1;
      screen.globalCompositeOperation = 'source-over';
      screen.imageSmoothingEnabled = false;

      mc.setTransform(1, 0, 0, 1, 0, 0);
      mc.globalAlpha = 1;
      mc.globalCompositeOperation = 'source-over';
      mc.clearRect(0, 0, NEKO_WIDTH, NEKO_HEIGHT);
      mc.drawImage(layer, 0, 0);

      mc.globalCompositeOperation = 'source-in';
      mc.fillStyle = p.E;
      mc.fillRect(0, 0, NEKO_WIDTH, NEKO_HEIGHT);
      mc.globalCompositeOperation = 'source-over';

      for (const [ox, oy] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ]) {
        screen.drawImage(mask, ox, oy);
      }

      screen.drawImage(layer, 0, 0);
      screen.restore();
    };

    const renderFrame = (now: number) => {
      day = themeRef.current === 'light';
      p = getNekoPalette(day);

      const dtSec = Math.min(0.08, Math.max(0.001, (now - lastRenderNow) / 1000));
      lastRenderNow = now;

      const t = now / 1000;
      const manualActive = manualStartRef.current !== null && now < manualUntilRef.current;
      const sceneQ = manualActive
        ? (now - (manualStartRef.current ?? startOrigin)) / 1000
        : (now - startOrigin) / 1000;

      const activeState = stateRef.current;
      const audioFrame = activeState === 'playing' ? getWaveFrameRef.current?.(16) : undefined;
      const isAudioLive = Boolean(audioFrame && audioFrame.isPlaying);
      const audioSync = isAudioLive && audioFrame
        ? {
            amplitude: audioFrame.amplitude,
            peak: audioFrame.peak,
            bass: audioFrame.bass,
            mid: audioFrame.mid,
            treble: audioFrame.treble,
            phase: audioFrame.phase,
            songTimeSec: audioFrame.songTimeSec,
          }
        : activeState === 'playing'
          ? { amplitude: 0, peak: 0, bass: 0, mid: 0, treble: 0, phase: 0, songTimeSec: 0 }
          : undefined;

      const liveEnergy = audioSync
        ? clamp(audioSync.amplitude * 0.5 + audioSync.bass * 0.35 + audioSync.mid * 0.15, 0, 1)
        : 0;
      const tailSpeed =
        activeState === 'playing' && !manualActive
          ? liveEnergy > 0.015
            ? 2.2 + liveEnergy * 5.6 + (audioSync?.bass ?? 0) * 2.4
            : 1.05
          : smoothSleep > 0.5
            ? 0.8
            : smoothGroom > 0.3
              ? 1.35
              : 1.65;
      tailPhase += dtSec * tailSpeed;

      const target = computeNekoPose({
        timeSec: t,
        sceneQ,
        catState: activeState,
        manualOverride: manualActive,
        audio: audioSync,
        tailPhase,
      });

      const poseRate = initialized ? computeSmoothFactor(stepGuard.isLite() ? 0.24 : 0.18, dtSec) : 1;
      const playSmoothRate = initialized ? computeSmoothFactor(stepGuard.isLite() ? 0.36 : 0.28, dtSec) : 1;
      const attackRate = initialized ? computeSmoothFactor(stepGuard.isLite() ? 0.5 : 0.42, dtSec) : 1;
      const releaseRate = initialized ? computeSmoothFactor(0.24, dtSec) : 1;
      const audioBlend = (cur: number, next: number) =>
        cur + (next - cur) * (Math.abs(next) > Math.abs(cur) ? attackRate : releaseRate);
      initialized = true;

      smoothUp += (target.up - smoothUp) * poseRate;
      smoothPlay += (target.play - smoothPlay) * poseRate;
      smoothSleep += (target.sleep - smoothSleep) * poseRate;
      smoothYawn += (target.yawn - smoothYawn) * poseRate;
      smoothStretch += (target.stretch - smoothStretch) * poseRate;
      smoothGroom += (target.groom - smoothGroom) * poseRate;
      smoothLook += (target.look - smoothLook) * poseRate;
      smoothMeow = audioBlend(smoothMeow, target.meow);
      smoothReach += (target.reach - smoothReach) * playSmoothRate;
      smoothLift += (target.lift - smoothLift) * playSmoothRate;
      smoothHx += (target.hx - smoothHx) * (activeState === 'playing' ? playSmoothRate : poseRate);
      smoothHy += (target.hy - smoothHy) * (activeState === 'playing' ? playSmoothRate : poseRate);
      smoothHip += (target.hip - smoothHip) * (activeState === 'playing' ? playSmoothRate : poseRate);
      smoothChest += (target.chest - smoothChest) * (activeState === 'playing' ? playSmoothRate : poseRate);
      smoothShoulder += (target.shoulder - smoothShoulder) * (activeState === 'playing' ? playSmoothRate : poseRate);
      smoothTurn += (target.turn - smoothTurn) * poseRate;
      smoothAngle += (target.angle - smoothAngle) * poseRate;
      smoothBallX += (target.ballX - smoothBallX) * (activeState === 'playing' ? playSmoothRate : poseRate);
      smoothBallY += (target.ballY - smoothBallY) * (activeState === 'playing' ? playSmoothRate : poseRate);
      smoothBallSquash = audioBlend(smoothBallSquash, target.ballSquash);
      smoothEarL = audioBlend(smoothEarL, target.earTwitchLeft);
      smoothEarR = audioBlend(smoothEarR, target.earTwitchRight);
      smoothWhisker += (target.whiskerVib - smoothWhisker) * playSmoothRate;
      smoothTailSwing += (target.tailSwing - smoothTailSwing) * (activeState === 'playing' ? playSmoothRate : poseRate);
      smoothEyeBoost = audioBlend(smoothEyeBoost, target.eyeBoost);
      smoothBeatPulse = audioBlend(smoothBeatPulse, target.beatPulse);

      // Track yarn ball while playing, gently notice user cursor while idling/looking around
      const targetGazeX =
        smoothPlay > 0.25
          ? clamp((smoothBallX - smoothHx) / 28, -1, 1)
          : (target.lookDir * 0.65 + pointerOffsetX * 0.55) * (1 - smoothSleep);
      const targetGazeY =
        smoothPlay > 0.25
          ? clamp((smoothBallY - smoothHy) / 35, -1, 1)
          : pointerOffsetY * 0.45 * (1 - smoothSleep);
      gazeX += (targetGazeX - gazeX) * 0.22;
      gazeY += (targetGazeY - gazeY) * 0.22;

      if (buttonRef.current) {
        buttonRef.current.dataset.audioAmp = target.energy.toFixed(2);
        buttonRef.current.dataset.audioBeat = smoothBeatPulse.toFixed(2);
        buttonRef.current.dataset.catActivity =
          smoothPlay > 0.4
            ? 'play'
            : smoothSleep > 0.5
              ? 'sleep'
              : smoothYawn > 0.35
                ? 'yawn'
                : smoothStretch > 0.35
                  ? 'stretch'
                  : smoothGroom > 0.35
                    ? 'groom'
                    : 'look';
      }

      const s: NekoPose = {
        ...target,
        up: smoothUp,
        play: smoothPlay,
        sleep: smoothSleep,
        yawn: smoothYawn,
        stretch: smoothStretch,
        groom: smoothGroom,
        look: smoothLook,
        meow: smoothMeow,
        reach: smoothReach,
        lift: smoothLift,
        hx: smoothHx,
        hy: smoothHy,
        hip: smoothHip,
        chest: smoothChest,
        shoulder: smoothShoulder,
        turn: smoothTurn,
        angle: smoothAngle,
        ballX: smoothBallX,
        ballY: smoothBallY,
        ballSquash: smoothBallSquash,
        earTwitchLeft: smoothEarL,
        earTwitchRight: smoothEarR,
        whiskerVib: smoothWhisker,
        tailSwing: smoothTailSwing,
        tailWavePhase: tailPhase,
        eyeBoost: smoothEyeBoost,
        beatPulse: smoothBeatPulse,
      };

      drawGroundShadow();

      catCtx.clearRect(0, 0, NEKO_WIDTH, NEKO_HEIGHT);
      c = catCtx;

      // Exact layered draw order: tail -> far legs -> body -> near legs -> chest ruff -> wrapped tail -> head -> grooming paw
      drawTail(t, s);
      drawHindleg(s, true);
      drawForeleg(s, true);
      drawBody(s);

      if (shouldDrawNearHindleg(s)) drawHindleg(s);
      else drawPaw(139, 110);

      drawForeleg(s);

      oval(s.shoulder - 2, s.chest - 1, 12, 10, p.F);
      poly(
        [
          [s.shoulder - 13, s.chest],
          [s.shoulder - 4, s.chest + 4],
          [s.shoulder + 3, s.chest + 1],
          [s.shoulder + 5, s.chest + 8],
          [s.shoulder - 3, s.chest + 12],
          [s.shoulder - 10, s.chest + 9],
        ],
        p.W,
      );

      drawTail(t, s, true);
      drawHead(t, s);
      drawGroomingForearm(s);

      c = screen;
      composite();

      if (s.play > 0.01) {
        c.globalAlpha = s.play;
        oval(s.ballX, 115, 7 + s.ballSquash * 2, 1, p.ballShadow);
        drawBall(s.ballX, s.ballY, target.ballSpin, s.ballSquash);
        c.globalAlpha = 1;
      }

      if (s.sleep > 0.05) {
        drawSleepLetters(t, s.sleep);
      } else if (s.play > 0.25 && target.energy > 0.04 && !manualActive) {
        drawMusicNotes(t, s.play, target.energy, s.beatPulse);
      }
      return s.sleep > 0.45 && !manualActive;
    };

    const isCoarseMobile =
      window.matchMedia?.('(pointer: coarse)').matches ||
      /Android|iPhone|iPad|iPod|Mobile|wv|Capacitor/i.test(navigator.userAgent || '');
    let lastIsSleepingOrIdle = false;

    const animate = (now: number) => {
      if (document.hidden) {
        rafId = 0;
        return;
      }
      const minFrameMs = lastIsSleepingOrIdle
        ? 1000 / 16
        : isCoarseMobile
          ? 1000 / 24
          : stepGuard.isLite()
            ? 1000 / 24
            : 1000 / 60;
      if (now - lastDraw >= minFrameMs) {
        lastDraw = now;
        const t0 = performance.now();
        lastIsSleepingOrIdle = renderFrame(now);
        stepGuard.recordFrameDuration(performance.now() - t0);
      }
      rafId = window.requestAnimationFrame(animate);
    };

    const onVisibility = () => {
      if (!document.hidden && !rafId) {
        lastRenderNow = performance.now();
        rafId = window.requestAnimationFrame(animate);
      }
    };
    document.addEventListener('visibilitychange', onVisibility);

    renderFrame(performance.now());
    rafId = window.requestAnimationFrame(animate);

    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pointermove', handlePointerMove);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, []);

  const handleTap = () => {
    const now = performance.now();
    const currentQ =
      manualStartRef.current !== null && now < manualUntilRef.current
        ? (now - manualStartRef.current) / 1000
        : 0;
    const nextMarker = getNextSceneMarker(currentQ);
    manualStartRef.current = now - nextMarker * 1000;
    manualUntilRef.current = now + 12_000;
  };

  const stateLabel =
    catState === 'playing'
      ? 'Ginger tabby playing with yarn ball'
      : catState === 'buffering'
        ? 'Ginger tabby waiting'
        : 'Ginger tabby relaxing';

  return (
    <button
      ref={buttonRef}
      type="button"
      onClick={handleTap}
      data-testid="cat-mode-button"
      data-cat-state={catState}
      data-cat-coat="ginger-tabby-white"
      data-audio-reactive="true"
      data-audio-active={catState === 'playing' ? 'true' : 'false'}
      data-audio-amp="0.00"
      data-audio-beat="0.00"
      aria-label={`Animated pixel cat (${stateLabel}). Click to change pose.`}
      title="Tap to change pose"
      className="relative shrink-0 block select-none cursor-pointer pointer-events-auto focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--kova-signal)] rounded-xl -mb-[26px] sm:-mb-[32px] z-30"
    >
      <canvas
        ref={canvasRef}
        width={NEKO_WIDTH}
        height={NEKO_HEIGHT}
        data-testid="square-white-cat"
        className="w-[180px] h-[119px] sm:w-[224px] sm:h-[148px] block [image-rendering:pixelated]"
        aria-label={`Animated pixel cat (${stateLabel})`}
      />
    </button>
  );
});
