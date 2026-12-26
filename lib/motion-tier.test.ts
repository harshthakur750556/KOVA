import assert from 'node:assert/strict';
import test from 'node:test';
import {
  computeSmoothFactor,
  createFrameStepDownGuard,
  parseCssColorToRgb,
} from './motion-tier';

test('parseCssColorToRgb parses hex and rgb strings cleanly with safe fallback', () => {
  assert.deepEqual(parseCssColorToRgb('#ff6b35'), [255, 107, 53]);
  assert.deepEqual(parseCssColorToRgb('#f60'), [255, 102, 0]);
  assert.deepEqual(parseCssColorToRgb('rgb(56, 189, 248)'), [56, 189, 248]);
  assert.deepEqual(parseCssColorToRgb('invalid'), [155, 123, 255]);
});

test('computeSmoothFactor keeps exponential smoothing consistent across 30Hz, 60Hz, and 120Hz', () => {
  const f60 = computeSmoothFactor(0.25, 1 / 60);
  const f120 = computeSmoothFactor(0.25, 1 / 120);
  const f30 = computeSmoothFactor(0.25, 1 / 30);

  // Applying two 120Hz steps should equal one 60Hz step
  const twoSteps120 = 1 - Math.pow(1 - f120, 2);
  assert.ok(Math.abs(twoSteps120 - f60) < 1e-6);

  // Applying two 60Hz steps should equal one 30Hz step
  const twoSteps60 = 1 - Math.pow(1 - f60, 2);
  assert.ok(Math.abs(twoSteps60 - f30) < 1e-6);
});

test('createFrameStepDownGuard stays smooth at 60fps and only steps down on sustained slow frames', () => {
  const guard = createFrameStepDownGuard({ slowThresholdMs: 28, consecutiveLimit: 4, initialLite: false });
  assert.equal(guard.isLite(), false);

  // Transient spikes must not force lite mode
  guard.recordFrameDuration(35);
  guard.recordFrameDuration(35);
  guard.recordFrameDuration(8);
  assert.equal(guard.isLite(), false);

  // Sustained slow frames trigger lite mode
  guard.recordFrameDuration(34);
  guard.recordFrameDuration(36);
  guard.recordFrameDuration(33);
  guard.recordFrameDuration(35);
  assert.equal(guard.isLite(), true);

  // Sustained fast frames recover smoothly back to 60fps
  for (let i = 0; i < 65; i++) {
    guard.recordFrameDuration(4);
  }
  assert.equal(guard.isLite(), false);
});
