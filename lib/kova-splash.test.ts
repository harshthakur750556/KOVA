import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildInkStrokes,
  computeFitTransform,
  computeLetteringState,
  computeSoundlinePhase,
  computeSoundlineState,
  computeTileStates,
  computeWaveAmplitude,
  easeBack,
  getSplashBootPhase,
  getSplashTimelineMetrics,
  SPLASH_DESIGN_HEIGHT,
  SPLASH_DESIGN_WIDTH,
  SPLASH_SLOTS,
  unit,
} from './kova-splash';

test('SPLASH_SLOTS has 16 infinity tiles with orange crossover/lower loop at indices 4..11', () => {
  assert.equal(SPLASH_SLOTS.length, 16);
  const tiles = computeTileStates(3000);
  assert.equal(tiles.length, 16);
  for (let i = 0; i < 16; i += 1) {
    assert.equal(tiles[i].orange, i >= 4 && i <= 11, `index ${i} orange flag mismatch`);
    assert.equal(tiles[i].scale, 1, `index ${i} should be settled to scale 1 at t=3000`);
  }
});

test('easeBack and unit clamp cleanly with exact endpoints', () => {
  assert.equal(unit(-5), 0);
  assert.equal(unit(0.4), 0.4);
  assert.equal(unit(9), 1);
  assert.ok(Math.abs(easeBack(0)) < 1e-6);
  assert.ok(Math.abs(easeBack(1) - 1) < 1e-6);
  // easeBack intentionally overshoots slightly before settling at 1
  assert.ok(easeBack(0.75) > 1);
});

test('ink strokes build K, O, V, A with ~5s total animation timeline', () => {
  const strokes = buildInkStrokes();
  assert.deepEqual(
    strokes.map((s) => s.id),
    ['k-stem', 'k-arms', 'o', 'v', 'a', 'a-bar'],
  );
  assert.equal(strokes[0].start, 2000);
  for (let i = 1; i < strokes.length; i += 1) {
    const prev = strokes[i - 1];
    assert.ok(Math.abs(strokes[i].start - (prev.start + prev.duration + 90)) < 1e-6);
  }
  const metrics = getSplashTimelineMetrics(strokes);
  assert.ok(metrics.end > 4500 && metrics.end < 5600, `Expected end ~5.2s, got ${metrics.end}`);
  assert.equal(metrics.holdEnd, metrics.end + 400);

  // Verify O stroke closes almost completely around (122, 340)
  const oStroke = strokes[2];
  assert.ok(oStroke.length > 120 && oStroke.length < 135, `Unexpected O length ${oStroke.length}`);
  assert.ok(Math.abs(oStroke.points[0].x - 122) < 0.01);
  assert.ok(Math.abs(oStroke.points[0].y - 318) < 0.01);
});

test('pen position is null before lettering, active mid-stroke, null in gaps and after completion', () => {
  const strokes = buildInkStrokes();
  const metrics = getSplashTimelineMetrics(strokes);

  assert.equal(computeLetteringState(1500, strokes).pen, null);
  assert.equal(computeLetteringState(1500, strokes).visibleSegments.length, 0);

  const midFirst = strokes[0].start + strokes[0].duration * 0.5;
  const midState = computeLetteringState(midFirst, strokes);
  assert.ok(midState.pen !== null);
  assert.ok(Math.abs(midState.pen.x - 59) < 0.01);
  assert.ok(Math.abs(midState.pen.y - 340) < 0.01);

  const inGap = strokes[0].start + strokes[0].duration + 45;
  assert.equal(computeLetteringState(inGap, strokes).pen, null);

  const doneState = computeLetteringState(metrics.end, strokes);
  assert.equal(doneState.pen, null);
  assert.equal(doneState.visibleSegments.length, 6);
});

test('soundline integrated phase is monotonically non-decreasing and decelerates smoothly to zero velocity', () => {
  const strokes = buildInkStrokes();
  const { writeEnd, end } = getSplashTimelineMetrics(strokes);

  let prevPhase = computeSoundlinePhase(1500, writeEnd);
  let prevDelta = Infinity;
  for (let t = 1520; t <= end + 400; t += 20) {
    const phase = computeSoundlinePhase(t, writeEnd);
    const delta = phase - prevPhase;
    assert.ok(delta >= -1e-9, `Soundline phase reversed at t=${t}: ${phase} < ${prevPhase}`);
    if (t > writeEnd + 20) {
      assert.ok(delta <= prevDelta + 1e-6, `Velocity should decrease during calm phase at t=${t}`);
      prevDelta = delta;
    }
    prevPhase = phase;
  }

  const endVelocity =
    computeSoundlinePhase(end + 20, writeEnd) - computeSoundlinePhase(end, writeEnd);
  assert.equal(endVelocity, 0, 'Soundline must settle to a complete stop at end');

  const soundline = computeSoundlineState(end, writeEnd, null);
  assert.equal(soundline.grow, 1);
  assert.equal(soundline.calm, 1);
  assert.equal(soundline.strands.length, 3);
  assert.equal(soundline.strands[0].points.length, 121);
});

test('tiles bounce during beat phase and settle smoothly into exact 4x8 infinity grid', () => {
  const beatA = computeTileStates(200);
  const beatB = computeTileStates(450);
  assert.notEqual(beatA[0].y, beatB[0].y, 'Tiles should bounce during beat phase');

  const settled = computeTileStates(2200);
  for (const tile of settled) {
    const expectedX = 150 + (tile.col - 1.5) * 34;
    const expectedY = 44 + tile.row * 34;
    assert.ok(Math.abs(tile.x - expectedX) < 1e-6);
    assert.ok(Math.abs(tile.y - expectedY) < 1e-6);
    assert.equal(tile.scale, 1);
  }
});

test('wave amplitude decays exponentially toward 8 and fit transform centers design space', () => {
  assert.equal(computeWaveAmplitude(0), 34);
  assert.ok(computeWaveAmplitude(1400) < 18 && computeWaveAmplitude(1400) > 17);
  assert.ok(computeWaveAmplitude(10000) < 8.1);

  const desktop = computeFitTransform(1440, 900);
  assert.ok(Math.abs(desktop.scale - 900 / SPLASH_DESIGN_HEIGHT) < 1e-6);
  assert.ok(Math.abs(desktop.offsetY) < 1e-6);
  assert.ok(desktop.offsetX > 0);

  const mobile = computeFitTransform(390, 844);
  assert.ok(Math.abs(mobile.scale - 390 / SPLASH_DESIGN_WIDTH) < 1e-6);
  assert.ok(Math.abs(mobile.offsetX) < 1e-6);
  assert.ok(mobile.offsetY > 0);
});

test('getSplashBootPhase transitions through beat, settle, lettering, calm, and hold', () => {
  const metrics = getSplashTimelineMetrics(buildInkStrokes());
  assert.equal(getSplashBootPhase(0, metrics), 'beat');
  assert.equal(getSplashBootPhase(1500, metrics), 'settle');
  assert.equal(getSplashBootPhase(2100, metrics), 'lettering');
  assert.equal(getSplashBootPhase(metrics.writeEnd + 100, metrics), 'calm');
  assert.equal(getSplashBootPhase(metrics.end, metrics), 'hold');
});
