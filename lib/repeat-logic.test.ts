import test from 'node:test';
import assert from 'node:assert/strict';
import {
  REPEAT_COUNT_STEPS,
  formatRepeatBadge,
  nativeToRepeatCount,
  nextOnComplete,
  ordinalToRepeatMode,
  repeatCountToNative,
  repeatCountToSliderIndex,
  repeatModeToOrdinal,
  resolveCompletionWithRepeatCount,
  sliderIndexToRepeatCount,
} from './repeat-logic';

test('nextOnComplete matches exact Off/All/One formula', () => {
  assert.equal(nextOnComplete(0, 0, 'all'), null);
  assert.equal(nextOnComplete(2, 5, 'one'), 2);
  assert.equal(nextOnComplete(4, 5, 'all'), 0);
  assert.equal(nextOnComplete(2, 5, 'all'), 3);
  assert.equal(nextOnComplete(2, 5, 'off'), 3);
  assert.equal(nextOnComplete(4, 5, 'off'), null);
});

test('repeat slider steps cover 1x 3x 5x 10x 15x and infinite', () => {
  assert.deepEqual([...REPEAT_COUNT_STEPS], [1, 3, 5, 10, 15, 'infinite']);
  REPEAT_COUNT_STEPS.forEach((step, idx) => {
    assert.equal(repeatCountToSliderIndex(step), idx);
    assert.equal(sliderIndexToRepeatCount(idx), step);
  });
  assert.equal(repeatCountToNative('infinite'), -1);
  assert.equal(nativeToRepeatCount(-1), 'infinite');
  assert.equal(nativeToRepeatCount(5), 5);
  assert.equal(nativeToRepeatCount(7), 'infinite');
  assert.equal(ordinalToRepeatMode(repeatModeToOrdinal('off')), 'off');
  assert.equal(ordinalToRepeatMode(repeatModeToOrdinal('all')), 'all');
  assert.equal(ordinalToRepeatMode(repeatModeToOrdinal('one')), 'one');
  assert.equal(formatRepeatBadge('off', 3), null);
  assert.equal(formatRepeatBadge('one', 3), '3×');
  assert.equal(formatRepeatBadge('all', 'infinite'), '∞');
});

test('resolveCompletionWithRepeatCount handles finite and infinite repeat counts', () => {
  // One mode with 3x repeats current song 3 times, then advances to next track
  const r1 = resolveCompletionWithRepeatCount({ index: 1, queueLength: 4, mode: 'one', count: 3, repeatsDone: 0 });
  assert.deepEqual(r1, { action: 'replay_current', nextIndex: 1, nextRepeatsDone: 1 });
  const r2 = resolveCompletionWithRepeatCount({ index: 1, queueLength: 4, mode: 'one', count: 3, repeatsDone: 1 });
  assert.deepEqual(r2, { action: 'replay_current', nextIndex: 1, nextRepeatsDone: 2 });
  const r3 = resolveCompletionWithRepeatCount({ index: 1, queueLength: 4, mode: 'one', count: 3, repeatsDone: 2 });
  assert.deepEqual(r3, { action: 'replay_current', nextIndex: 1, nextRepeatsDone: 3 });
  const r4 = resolveCompletionWithRepeatCount({ index: 1, queueLength: 4, mode: 'one', count: 3, repeatsDone: 3 });
  assert.deepEqual(r4, { action: 'advance', nextIndex: 2, nextRepeatsDone: 0 });

  // One mode infinite always replays current song
  const inf = resolveCompletionWithRepeatCount({ index: 2, queueLength: 4, mode: 'one', count: 'infinite', repeatsDone: 99 });
  assert.equal(inf.action, 'replay_current');
  assert.equal(inf.nextIndex, 2);

  // All mode with 1x loops once at end of queue, then stops
  const a1 = resolveCompletionWithRepeatCount({ index: 3, queueLength: 4, mode: 'all', count: 1, repeatsDone: 0 });
  assert.deepEqual(a1, { action: 'advance', nextIndex: 0, nextRepeatsDone: 1 });
  const a2 = resolveCompletionWithRepeatCount({ index: 3, queueLength: 4, mode: 'all', count: 1, repeatsDone: 1 });
  assert.deepEqual(a2, { action: 'stop', nextIndex: null, nextRepeatsDone: 0 });

  // Off mode stops at end of queue
  const o1 = resolveCompletionWithRepeatCount({ index: 3, queueLength: 4, mode: 'off', count: 'infinite', repeatsDone: 0 });
  assert.deepEqual(o1, { action: 'stop', nextIndex: null, nextRepeatsDone: 0 });
});
