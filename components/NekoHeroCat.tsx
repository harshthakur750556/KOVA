'use client';

import React, { useEffect, useRef } from 'react';
import type { AudioWaveFrame } from '@/lib/audio-wave';
import type { ThemeMode } from '@/lib/types';
import { computeSmoothFactor, createFrameStepDownGuard, getInitialMotionTier } from '@/lib/motion-tier';
import {
  clamp,
  computeNekoPose,
  getNekoPalette,
  getNextSceneMarker,
  mix,
  NEKO_HEIGHT,
  NEKO_WIDTH,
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

    [screen, catCtx, mc, spriteCtx, rotatedCtx].forEach((ctx) => {
      ctx.imageSmoothingEnabled = false;
    });

    const stepGuard = createFrameStepDownGuard({
      slowThresholdMs: 28,
      consecutiveLimit: 18,
      initialLite: getInitialMotionTier() === 'lite',
    });

    let c: CanvasRenderingContext2D = screen;
    let p: NekoPalette = getNekoPalette(themeRef.current === 'light');
    let day = themeRef.current === 'light';
    let gazeX = 0;
    let gazeY = 0;
    const startOrigin = performance.now();
    let lastDraw = 0;
    let lastRenderNow = startOrigin;
    let tailPhase = 0;
    let rafId = 0;

    // Smoothly interpolated pose envelope (never pops between idle / playing / buffering)
    let smoothUp = stateRef.current === 'playing' ? 1 : 0;
    let smoothPlay = stateRef.current === 'playing' ? 1 : 0;
    let smoothSleep = 0;
    let smoothYawn = 0;
    let smoothStretch = 0;
    let smoothMeow = 0;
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
    let smoothEarL = 0;
    let smoothEarR = 0;
    let smoothWhisker = 0;
    let smoothTailSwing = 0;
    let smoothEyeBoost = 0;
    let smoothBeatPulse = 0;
    let initialized = false;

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

    /* Subtle grounded contact shadow (blends seamlessly into hero banner without standalone box) */
    const drawGroundShadow = () => {
      screen.clearRect(0, 0, NEKO_WIDTH, NEKO_HEIGHT);
      c = screen;
      oval(112, 115, 66, 2, p.shadow);
    };

    /* SINGLE CONTINUOUS TAIL (patched override: resting, raised, wrapped forward when sleeping) */
    const drawTail = (_t: number, s: NekoPose, front = false) => {
      const z = s.sleep;
      const u = s.up;
      const wave = s.tailSwing;
      const ampPx = 5 + s.bass * 3.5 + s.energy * 2;

      if (!front) {
        const a = [151, s.hip + 2];
        const b = [189 - 12 * z, 87 - 27 * u + 4 * z];
        const dxTip = clamp(207 + wave * ampPx - 30 * z, 155, 214);
        const exTip = clamp(175 + wave * ampPx - 14 * z, 145, 212);
        const d = [dxTip, 143 - 110 * u - 23 * z];
        const e = [exTip, 132 - 105 * u - 33 * z];

        const points = curve(a, b, d, e, 60);
        strip(points, 7, p.D);
        strip(points, 6, p.F);

        points.forEach(([x, y], i) => {
          if (i > 50 && z < 0.5) oval(x, y, 6, 6, p.W);
          else if ((i > 12 && i < 17) || (i > 26 && i < 31) || (i > 39 && i < 44)) {
            oval(x, y, 6, 6, p.M);
          }
        });

        points.forEach(([x, y], i) => {
          if (i % 8 === 0 && i < 46) rect(x + 3, y - 3, 2, 2, p.H);
        });

        if (z < 0.5) {
          const [x, y] = points[60];
          rect(x - 3, y + 3, 6, 2, p.S);
        }
        return;
      }

      if (z < 0.1) return;

      const root = [175 + wave * ampPx - 14 * z, 132 - 33 * z];
      let points = curve(root, [169, 114], [136, 113], [113, 106], 45);
      points = points.slice(0, max(1, R(points.length * z)));

      strip(points, 7, p.D);
      strip(points, 6, p.F);

      points.forEach(([x, y], i) => {
        if (i > points.length - 8) oval(x, y, 5, 5, p.W);
        else if (i % 14 < 4) oval(x, y, 5, 5, p.M);
      });
    };

    /* NATURAL FRONT & HIND PAWS (patched override) */
    const drawPaw = (x: number, y: number, far = false, raised = false) => {
      local(x, y, () => {
        const color = far ? p.S : p.W;
        if (raised) {
          oval(0, 0, 8, 5, color);
          rect(-7, -2, 14, 5, color);
          rect(-6, 3, 12, 2, p.S);
          rect(-5, 0, 1, 3, '#93939d');
          rect(-1, 1, 1, 3, '#93939d');
          rect(3, 1, 1, 3, '#93939d');
          rect(-4, -3, 5, 1, p.W);
          return;
        }
        rect(-6, -5, 13, 3, color);
        rect(-8, -3, 17, 6, color);
        rect(-7, 3, 15, 2, far ? p.M : p.S);
        rect(-4, 0, 1, 4, '#94949e');
        rect(2, 0, 1, 4, '#94949e');
        rect(-5, -1, 2, 1, p.S);
        rect(2, -1, 2, 1, p.S);
        rect(-5, -4, 6, 1, p.W);
      });
    };

    /* TAPERED FRONT LEGS (patched override) */
    const drawForeleg = (s: NekoPose, far = false) => {
      const sx = s.shoulder + (far ? 10 : -4);
      const sy = s.chest - 2;
      const px = far
        ? mix(87, 102, s.up) - 10 * s.stretch
        : 61 + 23 * s.up - 19 * s.stretch - 32 * s.reach;
      const py = 110 - (far ? 0 : s.lift * 0.8);

      const ex = mix(sx, px, 0.5) + mix(6, 2, s.up);
      const ey = mix(sy, py, 0.5) - 2 * s.reach;

      const dx = px - sx;
      const dy = py - sy;
      const length = max(1, Math.hypot(dx, dy));
      const nx = -dy / length;
      const ny = dx / length;

      const a = curve(
        [sx + nx * 11, sy + ny * 11],
        [sx + nx * 10, sy + ny * 10 + 4],
        [ex + nx * 7, ey + ny * 7],
        [px + nx * 5, py + ny * 5],
        22,
      );
      const b = curve(
        [px - nx * 5, py - ny * 5],
        [ex - nx * 7, ey - ny * 7],
        [sx - nx * 11, sy - ny * 11 + 5],
        [sx - nx * 11, sy - ny * 11],
        22,
      );

      poly([...a, ...b], far ? p.D : p.F);
      oval(sx, sy, 11, 11, far ? p.D : p.F);

      const wx = mix(ex, px, 0.4);
      const wy = mix(ey, py, 0.4);
      const sock = curve([wx, wy], [mix(wx, px, 0.4), mix(wy, py, 0.4)], [px, py - 2], [px, py], 12);
      strip(sock, 5, far ? p.M : p.W);

      drawPaw(px, py, far, !far && s.lift > 8);

      if (!far && s.up > 0.6 && s.reach < 0.2) {
        line(ex + 6, ey, ex + 6, ey + 4, p.D);
      }
    };

    /* HIND LEGS */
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

      const outer = curve(
        [x - 14, y - 3],
        [kneeX - 7, kneeY],
        [kneeX - 5, kneeY + 7],
        [hockX - 7, hockY],
        16,
      );
      const lower = curve([hockX - 7, hockY], [hockX - 7, hockY + 4], [px - 6, py - 7], [px - 7, py], 12);
      const back = curve([px + 7, py], [hockX + 7, hockY], [x + 16, y + 9], [x + 12, y - 5], 20);

      poly([...outer, ...lower, ...back], color);
      poly(
        [
          [px - 6, py - 9],
          [px + 6, py - 10],
          [px + 7, py + 2],
          [px - 7, py + 2],
        ],
        far ? p.M : p.W,
      );
      drawPaw(px, py, far);
    };

    /* CONTINUOUS BODY, NECK & SHOULDERS (base + patched override) */
    const drawBody = (s: NekoPose) => {
      const x = s.shoulder;
      const y = s.chest;
      const h = s.hip;

      const back = curve([x - 12, y - 13], [x + 12, y - 28], [130, h - 28], [152, h - 21], 26);
      const rump = curve([152, h - 21], [174, h - 15], [176, h + 14], [153, h + 20], 23);
      const belly = curve([153, h + 20], [129, h + 23], [105, y + 19], [x - 3, y + 20], 25);
      const neck = curve([x - 3, y + 20], [x - 22, y + 15], [x - 25, y - 5], [x - 12, y - 13], 18);

      poly([...back, ...rump, ...belly, ...neck], p.F);

      back.slice(4, 21).forEach(([bx, by], i) => {
        rect(bx, by + 1, 3, 2, i % 5 === 0 ? p.H : p.M);
      });

      const chest = curve([x - 18, y - 1], [x - 13, y + 17], [109, y + 8], [122, y + 16], 18);
      const underside = curve([122, y + 16], [109, y + 22], [x + 1, y + 21], [x - 12, y + 15], 18);
      poly([...chest, ...underside], p.W);

      for (const i of [9, 14, 19]) {
        const [a, b] = back[i];
        poly(
          [
            [a - 3, b + 2],
            [a + 3, b + 1],
            [a + 7, b + 7],
            [a + 6, b + 13],
            [a + 3, b + 9],
            [a, b + 5],
          ],
          p.M,
        );
      }

      oval(143, h + 2, 19, 18, p.haunchShade);
      oval(141, h + 4, 17, 16, p.F);

      const crease = curve([134, h - 7], [121, h - 2], [120, h + 11], [130, h + 16], 15);
      crease.forEach(([a, b]) => rect(a, b, 2, 2, p.D));

      line(151, h - 11, 158, h - 5, p.M, 3);
      line(156, h - 3, 161, h + 2, p.M, 2);

      poly(
        [
          [x - 7, y + 3],
          [x + 8, y + 6],
          [x + 4, y + 12],
          [x + 1, y + 10],
          [x - 4, y + 15],
          [x - 5, y + 10],
          [x - 10, y + 13],
        ],
        p.W,
      );

      // Connected neck & rounded shoulder mass (patched override)
      const sx = s.shoulder;
      const sy = s.chest;
      const hx = s.hx;
      const hy = s.hy;

      const upper = curve([hx + 6, hy - 12], [hx + 18, hy - 17], [sx + 1, sy - 19], [sx + 20, sy - 16], 20);
      const lower = curve([sx + 19, sy + 9], [sx + 6, sy + 17], [hx + 8, hy + 24], [hx - 3, hy + 13], 20);
      poly([...upper, ...lower], p.F);

      oval(sx + 2, sy - 1, 17, 17, p.F);

      poly(
        [
          [hx + 8, hy + 8],
          [hx + 20, hy + 9],
          [sx + 7, sy + 1],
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

      line(sx + 10, sy - 13, sx + 15, sy - 8, p.M, 2);
      line(sx + 13, sy - 7, sx + 17, sy - 4, p.M, 2);
    };

    /* EARS WITH TURN & RELAXATION */
    const drawEar = (side: number, t: number, s: NekoPose) => {
      mirror(side, () => {
        const far = side * s.turn > 0;
        const shrink = far ? abs(s.turn) * 5 : 0;
        const drop = R(s.sleep * 7 + s.yawn * 2);
        const twitch = R((side < 0 ? s.earTwitchLeft : s.earTwitchRight) * 4);
        const tip = 20 + twitch - shrink;

        poly(
          [
            [6, -14],
            [tip - 3, -34 + drop],
            [tip + 2, -34 + drop],
            [26 - shrink, -13],
            [24 - shrink, -6],
          ],
          p.W,
        );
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
        poly(
          [
            [14, -15],
            [tip, -26 + drop],
            [22 - shrink, -15],
            [19, -12],
          ],
          p.innerEar,
        );
        line(16, -16, tip, -22 + drop, p.S, 2);
        rect(13, -15, 4, 2, p.W);
        rect(17, -13, 4, 2, p.W);
      });
    };

    /* EXPRESSIVE GLOSSY EYES (patched override) */
    const drawEye = (x: number, y: number, wInput: number, s: NekoPose) => {
      const w = max(4, R(wInput));
      local(x, y, () => {
        const close = max(s.sleep, s.blink, s.yawn * 1.4);
        if (close > 0.65) {
          const direction = s.yawn > 0.2 ? -1 : 1;
          line(-w, -direction, -w + 2, direction, p.K, 2);
          rect(-w + 2, direction, w * 2 - 3, 2, p.K);
          line(w - 2, direction, w, -direction, p.K, 2);
          if (s.sleep > 0.5) rect(-w + 2, 4, w * 2 - 3, 1, p.S);
          return;
        }

        const baseH = s.play > 0.2 ? 7.5 + s.eyeBoost * 1.6 : 7;
        const h = max(3, R(baseH * (1 - close * 0.8)));
        const gx = R(clamp(gazeX, -1, 1));
        const gy = R(clamp(gazeY, -1, 1));

        oval(0, 0, w, h, p.K);
        if (h <= 3) {
          rect(-2, -1, 4, 1, p.W);
          return;
        }

        oval(gx, gy + 1, max(2, w - 2), h - 2, '#62626c');
        oval(gx, gy - 1, max(2, w - 3), h - 2, '#0c0c10');

        rect(-2 + gx, h - 2, 4, 1, '#aaaab4');
        rect(-1 + gx, h - 1, 2, 1, '#d5d5dc');

        rect(-3 + gx, -5 + gy, 3, 3, '#ffffff');
        rect(-2 + gx, -6 + gy, 2, 2, '#ffffff');
        rect(1 + gx, 1 + gy, 2, 2, '#ffffff');
        rect(-2 + gx, 3 + gy, 1, 1, '#bfbfc9');
      });
    };

    /* MOUTH — SLEEP, MEOW & YAWN WITH FANGS & TONGUE (patched override) */
    const drawMouth = (x: number, y: number, t: number, s: NekoPose) => {
      local(x, y, () => {
        const audioChirp = s.play > 0.2 && s.meow > 0.06 ? s.meow * (0.55 + s.beatPulse * 0.45) : 0;
        const open = max(s.yawn, audioChirp, s.meow * max(0, sin(t * 5)) * 0.65);

        oval(-5, 3, 6, 4, '#e7e7eb');
        oval(5, 3, 6, 4, '#e7e7eb');

        rect(-3, -1, 7, 2, p.K);
        rect(-2, 1, 5, 1, p.K);
        rect(-1, 2, 3, 1, p.K);
        rect(-2, -1, 3, 1, '#777782');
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
          const h = 4 + R(open * 11);
          const w = 4 + R(open * 4);

          oval(0, 6 + h / 2, w + 2, h / 2 + 3, p.W);
          oval(0, 6 + h / 2, w, h / 2 + 1, p.K);
          oval(0, 7 + h / 2, max(2, w - 2), max(1, h / 2 - 1), '#303037');

          if (open > 0.4) {
            rect(-6, 6, 3, 2, p.W);
            rect(-5, 8, 2, 2, p.W);
            rect(-4, 10, 1, 1, p.W);
            rect(4, 6, 3, 2, p.W);
            rect(4, 8, 2, 2, p.W);
            rect(4, 10, 1, 1, p.W);
          }

          const ty = 6 + h - 4;
          oval(0, ty, 4, 3, p.T);
          rect(-3, ty - 1, 6, 1, '#d0d0d8');
          rect(0, ty, 1, 2, '#777780');
          rect(-2, ty + 2, 5, 1, '#bfbfc7');
        }

        line(0, 4, -2, 6, p.K);
        rect(-5, 6, 4, 1, p.K);
        line(-5, 6, -7, 4, p.K);

        line(0, 4, 2, 6, p.K);
        rect(2, 6, 4, 1, p.K);
        line(5, 6, 7, 4, p.K);

        if (open < 0.08) rect(-2, 8, 5, 1, '#ababaf');
      });
    };

    /* ORIGINAL UNROTATED HEAD */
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
        poly(shape, p.W);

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

        poly(
          [
            [-24, -5],
            [-20, -14],
            [-14, -18],
            [-7, -21],
            [8, -21],
            [16, -18],
            [22, -13],
            [24, -5],
            [19, -8],
            [15, -12],
            [center + 7, -11],
            [center + 4, -13],
            [center, -6],
            [center - 5, -13],
            [center - 9, -11],
            [-17, -12],
            [-21, -7],
          ],
          p.F,
        );

        poly(
          [
            [-8, -18],
            [-5, -25],
            [-1, -21],
            [2, -26],
            [6, -21],
            [9, -23],
            [10, -18],
          ],
          p.W,
        );
        poly(
          [
            [-6, -18],
            [-4, -22],
            [0, -19],
            [2, -23],
            [5, -19],
            [8, -20],
            [9, -18],
          ],
          p.F,
        );

        rect(center - 3, -17, 2, 5, p.M);
        rect(center + 2, -17, 2, 4, p.M);

        for (const side of [-1, 1]) {
          const far = side * turn > 0;
          const eyeX = R(center + side * 10 * (1 - 0.25 * amount));
          const width = R(6 - (far ? 4.5 : 1) * amount);
          if (!(far && amount > 0.85)) {
            drawEye(eyeX, -1, width, s);
            rect(eyeX - 3, -11, 7, 1, '#81818b');
          }
        }

        const muzzle = R(turn * 13);
        for (const side of [-1, 1]) {
          if (side * turn > 0.7) continue;
          const base = muzzle + side * 10;
          const tip = side * (32 - amount * 4) + center;
          const wiggle = R(s.whiskerVib);

          line(base, 5, tip, 1 + wiggle, p.whiskerMain);
          line(base, 8, tip + side * 2, 8 + wiggle, p.whiskerMid);
          line(base, 11, tip, 16 + wiggle, p.whiskerMain);

          rect(base, 6, 1, 1, '#85858e');
          rect(base + side * 3, 8, 1, 1, '#85858e');
          rect(base, 10, 1, 1, '#85858e');
        }

        drawMouth(muzzle, 4, t, s);
      });
    };

    /* TRUE NEAREST-NEIGHBOR PIXEL ROTATION (zero blurry seams) */
    const pixelRotate = (target: CanvasRenderingContext2D, x: number, y: number, angle: number) => {
      const src = spriteCtx.getImageData(0, 0, 96, 96);
      const pixels = new Uint32Array(src.data.buffer);
      const co = cos(angle);
      const si = sin(angle);

      rotatedPixels.fill(0);

      for (let Y = 0; Y < 96; Y++) {
        const dy = Y - 48;
        for (let X = 0; X < 96; X++) {
          const dx = X - 48;
          const sx = R(dx * co + dy * si) + 48;
          const sy = R(-dx * si + dy * co) + 48;
          if (sx < 0 || sy < 0 || sx >= 96 || sy >= 96) continue;
          const index = sy * 96 + sx;
          if (src.data[index * 4 + 3] > 127) {
            rotatedPixels[Y * 96 + X] = pixels[index];
            rotatedFrame.data[(Y * 96 + X) * 4 + 3] = 255;
          }
        }
      }

      rotatedCtx.putImageData(rotatedFrame, 0, 0);
      target.save();
      target.globalAlpha = 1;
      target.imageSmoothingEnabled = false;
      target.drawImage(rotatedCanvas, R(x) - 48, R(y) - 48);
      target.restore();
    };

    const drawHead = (t: number, s: NekoPose) => {
      const target = c;
      const turn = clamp(s.turn, -0.72, 0.72);
      const angle = R(clamp(s.angle, -0.31, 0.18) * 24) / 24;

      spriteCtx.setTransform(1, 0, 0, 1, 0, 0);
      spriteCtx.globalAlpha = 1;
      spriteCtx.globalCompositeOperation = 'source-over';
      spriteCtx.clearRect(0, 0, 96, 96);

      c = spriteCtx;
      drawHeadRaw(t, { ...s, hx: 48, hy: 48, angle: 0, turn });
      c = target;

      pixelRotate(target, s.hx, s.hy, angle);
    };

    /* CRISP EXPLICITLY-ROTATED YARN BALL (patched override) */
    const drawBall = (x: number, y: number, angle: number) => {
      local(x, y, () => {
        oval(0, 0, 8, 8, p.ballOuter);
        oval(0, 0, 7, 7, p.ballBody);

        const co = cos(angle);
        const si = sin(angle);
        for (let j = -6; j <= 6; j++) {
          for (let i = -6; i <= 6; i++) {
            if (i * i + j * j > 42) continue;
            const u = i * co + j * si;
            const v = -i * si + j * co;
            if (abs(v - 2 * sin(u * 0.45)) < 0.8) rect(i, j, 1, 1, p.W);
            else if (abs(u + 2 * sin(v * 0.5)) < 0.65) rect(i, j, 1, 1, '#bdbdc9');
          }
        }
        rect(-4, -5, 3, 2, p.W);
        rect(-5, -4, 2, 2, p.W);
      });
    };

    const drawSleepLetters = (t: number, sleep: number) => {
      for (let i = 0; i < 3; i++) {
        const u = (t * 0.3 + i / 3) % 1;
        const x = R(79 + u * 28);
        const y = R(64 - u * 35);
        const a = 3 + R(u * 4);
        c.globalAlpha = sin(u * PI) * sleep;
        rect(x, y, a, 1, p.E);
        line(x + a - 1, y, x, y + a - 1, p.E);
        rect(x, y + a - 1, a, 1, p.E);
        c.globalAlpha = 1;
      }
    };

    /* CLEAN 1PX EXTERNAL SILHOUETTE COMPOSITE (patched override) */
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

      // Continuously integrate tail phase so changing song amplitude never snaps or rewinds the tail
      const liveEnergy = audioSync ? clamp(audioSync.amplitude * 0.5 + audioSync.bass * 0.35 + audioSync.mid * 0.15, 0, 1) : 0;
      const tailSpeed =
        activeState === 'playing' && !manualActive
          ? liveEnergy > 0.015
            ? 1.8 + liveEnergy * 5.2 + (audioSync?.bass ?? 0) * 2.2
            : 1.0
          : smoothSleep > 0.5
            ? 0.8
            : 1.5;
      tailPhase += dtSec * tailSpeed;

      const target = computeNekoPose({
        timeSec: t,
        sceneQ,
        catState: activeState,
        manualOverride: manualActive,
        audio: audioSync,
        tailPhase,
      });

      const poseRate = initialized ? computeSmoothFactor(stepGuard.isLite() ? 0.28 : 0.18, dtSec) : 1;
      const attackRate = initialized ? computeSmoothFactor(stepGuard.isLite() ? 0.72 : 0.62, dtSec) : 1;
      const releaseRate = initialized ? computeSmoothFactor(0.28, dtSec) : 1;
      const audioBlend = (cur: number, next: number) =>
        cur + (next - cur) * (Math.abs(next) > Math.abs(cur) ? attackRate : releaseRate);
      initialized = true;

      smoothUp += (target.up - smoothUp) * poseRate;
      smoothPlay += (target.play - smoothPlay) * poseRate;
      smoothSleep += (target.sleep - smoothSleep) * poseRate;
      smoothYawn += (target.yawn - smoothYawn) * poseRate;
      smoothStretch += (target.stretch - smoothStretch) * poseRate;
      smoothMeow = audioBlend(smoothMeow, target.meow);
      smoothReach = audioBlend(smoothReach, target.reach);
      smoothLift = audioBlend(smoothLift, target.lift);
      smoothHx += (target.hx - smoothHx) * (activeState === 'playing' ? attackRate : poseRate);
      smoothHy += (target.hy - smoothHy) * (activeState === 'playing' ? attackRate : poseRate);
      smoothHip += (target.hip - smoothHip) * (activeState === 'playing' ? attackRate : poseRate);
      smoothChest += (target.chest - smoothChest) * (activeState === 'playing' ? attackRate : poseRate);
      smoothShoulder += (target.shoulder - smoothShoulder) * (activeState === 'playing' ? attackRate : poseRate);
      smoothTurn += (target.turn - smoothTurn) * poseRate;
      smoothAngle += (target.angle - smoothAngle) * (activeState === 'playing' ? attackRate : poseRate);
      smoothBallX += (target.ballX - smoothBallX) * (activeState === 'playing' ? attackRate : poseRate);
      smoothBallY += (target.ballY - smoothBallY) * (activeState === 'playing' ? attackRate : poseRate);
      smoothEarL = audioBlend(smoothEarL, target.earTwitchLeft);
      smoothEarR = audioBlend(smoothEarR, target.earTwitchRight);
      smoothWhisker += (target.whiskerVib - smoothWhisker) * attackRate;
      smoothTailSwing += (target.tailSwing - smoothTailSwing) * (activeState === 'playing' ? attackRate : poseRate);
      smoothEyeBoost = audioBlend(smoothEyeBoost, target.eyeBoost);
      smoothBeatPulse = audioBlend(smoothBeatPulse, target.beatPulse);

      gazeX += (smoothPlay * clamp((smoothBallX - smoothHx) / 28, -1, 1) - gazeX) * 0.24;
      gazeY += (smoothPlay * clamp((smoothBallY - smoothHy) / 35, -1, 1) - gazeY) * 0.24;

      if (buttonRef.current) {
        buttonRef.current.dataset.audioAmp = target.energy.toFixed(2);
        buttonRef.current.dataset.audioBeat = smoothBeatPulse.toFixed(2);
      }

      const s: NekoPose = {
        ...target,
        up: smoothUp,
        play: smoothPlay,
        sleep: smoothSleep,
        yawn: smoothYawn,
        stretch: smoothStretch,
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
        earTwitchLeft: smoothEarL,
        earTwitchRight: smoothEarR,
        whiskerVib: smoothWhisker,
        tailSwing: smoothTailSwing,
        eyeBoost: smoothEyeBoost,
        beatPulse: smoothBeatPulse,
      };

      drawGroundShadow();

      catCtx.clearRect(0, 0, NEKO_WIDTH, NEKO_HEIGHT);
      c = catCtx;

      // Exact Neko layer order
      drawTail(t, s);
      drawHindleg(s, true);
      drawForeleg(s, true);
      drawBody(s);

      if (s.up > 0.08) drawHindleg(s);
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

      c = screen;
      composite();

      if (s.play > 0.01) {
        c.globalAlpha = s.play;
        oval(s.ballX, 115, 7, 1, p.ballShadow);
        drawBall(s.ballX, s.ballY, target.ballSpin);
        c.globalAlpha = 1;
      }

      if (s.sleep > 0.05) {
        drawSleepLetters(t, s.sleep);
      }
    };

    const animate = (now: number) => {
      if (document.hidden) {
        rafId = 0;
        return;
      }
      const minFrameMs = stepGuard.isLite() ? 50 : 1000 / 30;
      if (now - lastDraw >= minFrameMs) {
        lastDraw = now;
        const t0 = performance.now();
        renderFrame(now);
        stepGuard.recordFrameDuration(performance.now() - t0);
      }
      rafId = window.requestAnimationFrame(animate);
    };

    const onVisibility = () => {
      if (!document.hidden && !rafId) {
        rafId = window.requestAnimationFrame(animate);
      }
    };
    document.addEventListener('visibilitychange', onVisibility);

    renderFrame(performance.now());
    rafId = window.requestAnimationFrame(animate);

    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, []);

  const handleTap = () => {
    const now = performance.now();
    const currentQ = manualStartRef.current !== null && now < manualUntilRef.current
      ? (now - manualStartRef.current) / 1000
      : 0;
    const nextMarker = getNextSceneMarker(currentQ);
    manualStartRef.current = now - nextMarker * 1000;
    manualUntilRef.current = now + 12_000;
  };

  const stateLabel =
    catState === 'playing'
      ? 'Playing with yarn ball'
      : catState === 'buffering'
        ? 'Resting (buffering)'
        : 'Resting and sleeping';

  return (
    <button
      ref={buttonRef}
      type="button"
      onClick={handleTap}
      data-testid="cat-mode-button"
      data-cat-state={catState}
      data-audio-reactive="true"
      data-audio-active={catState === 'playing' ? 'true' : 'false'}
      data-audio-amp="0.00"
      data-audio-beat="0.00"
      aria-label={`Animated pixel cat (${stateLabel}). Click to skip pose.`}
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
