import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildClockSyncedWaveFrame,
  computeTimeDomainAmplitude,
  resampleBands,
  sampleNormalizedWaveform,
} from './audio-wave';

test('computeTimeDomainAmplitude distinguishes silence from full-scale wave', () => {
  const silent = new Uint8Array(128).fill(128);
  const s = computeTimeDomainAmplitude(silent);
  assert.equal(s.amplitude, 0);
  assert.equal(s.peak, 0);

  const loud = new Uint8Array(128).map((_, i) => (i % 2 === 0 ? 220 : 36));
  const l = computeTimeDomainAmplitude(loud);
  assert.ok(l.amplitude > 0.7, `expected loud amplitude > 0.7, got ${l.amplitude}`);
  assert.ok(l.peak > 0.7, `expected loud peak > 0.7, got ${l.peak}`);
});

test('sampleNormalizedWaveform returns signed [-1..1] samples of exact requested length', () => {
  const samples = new Uint8Array([0, 128, 255, 128, 64, 192, 128, 255]);
  const wf = sampleNormalizedWaveform(samples, 4);
  assert.equal(wf.length, 4);
  for (const v of wf) {
    assert.ok(v >= -1 && v <= 1);
  }
});

test('resampleBands preserves envelope boundaries across different bar counts', () => {
  const src = [0.2, 0.8, 0.4, 0.9];
  const resampled = resampleBands(src, 10);
  assert.equal(resampled.length, 10);
  assert.ok(Math.abs(resampled[0] - 0.2) < 1e-6);
  assert.ok(Math.abs(resampled[resampled.length - 1] - 0.9) < 1e-6);
});

test('buildClockSyncedWaveFrame stays deterministic and phase-locked for identical songTimeSec', () => {
  const heroFrame = buildClockSyncedWaveFrame({ isPlaying: true, songTimeSec: 42.5, bpm: 120, barCount: 20 });
  const sheetFrame = buildClockSyncedWaveFrame({ isPlaying: true, songTimeSec: 42.5, bpm: 120, barCount: 44 });
  assert.equal(heroFrame.phase, sheetFrame.phase);
  assert.equal(heroFrame.songTimeSec, sheetFrame.songTimeSec);
  assert.ok(heroFrame.amplitude > 0.1 && sheetFrame.amplitude > 0.1);
  assert.equal(heroFrame.bands.length, 20);
  assert.equal(sheetFrame.bands.length, 44);
  assert.equal(sheetFrame.waveform.length, 48);

  const paused = buildClockSyncedWaveFrame({ isPlaying: false, songTimeSec: 42.5, idleClockSec: 10 });
  assert.equal(paused.isPlaying, false);
  assert.ok(paused.amplitude < 0.1);
});
