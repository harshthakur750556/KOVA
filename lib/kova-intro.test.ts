import assert from 'node:assert/strict';
import test from 'node:test';
import {
  computeSphereStates,
  computeTileLogoStates,
  easeBack,
  fastOutSlowIn,
  INTRO_COLORS,
  INTRO_TIMINGS,
  rnd,
  shouldToggleSlideControl,
  spline,
  TILE_SLOTS,
} from './kova-intro';

test('rnd is deterministic and bounded in [0, 1)', () => {
  const a = rnd(7, 42);
  const b = rnd(7, 42);
  const c = rnd(8, 42);
  assert.equal(a, b);
  assert.notEqual(a, c);
  for (let i = -25; i < 100; i += 1) {
    const val = rnd(i, 123456);
    assert.ok(Number.isFinite(val) && val >= 0 && val < 1, `rnd(${i}) out of bounds: ${val}`);
  }
});

test('spline produces smooth continuous values in [0, 1)', () => {
  const seed = 999;
  let prev = spline(0, 0, seed);
  assert.ok(prev >= 0 && prev < 1);
  for (let step = 1; step <= 80; step += 1) {
    const u = step * 0.05;
    const cur = spline(u, 0, seed);
    assert.ok(cur >= 0 && cur < 1, `spline(${u}) out of range: ${cur}`);
    assert.ok(Math.abs(cur - prev) < 0.25, `spline jumped sharply at u=${u}: ${prev} -> ${cur}`);
    prev = cur;
  }
});

test('fastOutSlowIn and easeBack match key boundary points', () => {
  assert.equal(fastOutSlowIn(0), 0);
  assert.equal(fastOutSlowIn(1), 1);
  const mid = fastOutSlowIn(0.5);
  assert.ok(mid > 0.7 && mid < 0.9, `expected fast-out-slow-in midpoint >0.7, got ${mid}`);

  assert.ok(Math.abs(easeBack(0)) < 1e-6);
  assert.equal(easeBack(1), 1);
  assert.ok(easeBack(0.75) > 0.95, 'easeBack should overshoot smoothly before settling');
});

test('computeSphereStates returns cyan and peach spheres with exact palette colors', () => {
  const states = computeSphereStates(650, 0.85, 7, 340, 710, 'intro');
  assert.equal(states.length, 2);
  assert.equal(states[0].id, 'cyan');
  assert.deepEqual(states[0].colors, ['#A5E3F0', '#3FA9C9', '#1B6E92']);
  assert.equal(states[0].diameter, 230);
  assert.equal(states[0].opacity, 0.85);

  assert.equal(states[1].id, 'peach');
  assert.deepEqual(states[1].colors, ['#FFE6D2', '#FFBC8C', '#E0895A']);
  assert.equal(states[1].diameter, 185);

  const moved = computeSphereStates(2400, 1, 7, 340, 710, 'intro');
  assert.ok(
    moved[0].cx !== states[0].cx || moved[0].cy !== states[0].cy,
    'sphere should drift smoothly over time',
  );
});

test('computeTileLogoStates bounces while active and settles cleanly to resting logo by 1950ms', () => {
  const rest = computeTileLogoStates(0, false, 69, 141);
  assert.equal(rest.length, TILE_SLOTS.length);
  assert.equal(rest.length, 16);

  // Indices 4..11 are orange (#FF9A66); outer indices are off-white (#FFFBF8)
  for (let i = 0; i < rest.length; i += 1) {
    assert.equal(
      rest[i].color,
      i >= 4 && i <= 11 ? INTRO_COLORS.tileOrange : INTRO_COLORS.tileWhite,
    );
  }

  const bouncing = computeTileLogoStates(500, true, 69, 141);
  const maxDeltaBounce = Math.max(...bouncing.map((tile, i) => Math.abs(tile.y - rest[i].y)));
  assert.ok(maxDeltaBounce > 2, `expected equalizer bounce movement at 500ms, got ${maxDeltaBounce}`);

  const settled = computeTileLogoStates(INTRO_TIMINGS.tileSettleEndMs, true, 69, 141);
  const maxDeltaSettled = Math.max(...settled.map((tile, i) => Math.abs(tile.y - rest[i].y)));
  assert.ok(maxDeltaSettled < 1e-4, `expected tiles settled at rest by 1950ms, got ${maxDeltaSettled}`);
});

test('shouldToggleSlideControl enforces exact drag thresholds', () => {
  // Turning ON requires >= 0.95
  assert.equal(shouldToggleSlideControl(false, 0.0), false);
  assert.equal(shouldToggleSlideControl(false, 0.8), false);
  assert.equal(shouldToggleSlideControl(false, 0.949), false);
  assert.equal(shouldToggleSlideControl(false, 0.95), true);
  assert.equal(shouldToggleSlideControl(false, 1.0), true);

  // Turning OFF requires <= 0.30
  assert.equal(shouldToggleSlideControl(true, 1.0), false);
  assert.equal(shouldToggleSlideControl(true, 0.5), false);
  assert.equal(shouldToggleSlideControl(true, 0.31), false);
  assert.equal(shouldToggleSlideControl(true, 0.3), true);
  assert.equal(shouldToggleSlideControl(true, 0.0), true);
});
