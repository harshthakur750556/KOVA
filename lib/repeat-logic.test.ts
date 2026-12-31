import test from 'node:test';
import assert from 'node:assert/strict';
import {
  REPEAT_COUNT_STEPS,
  coerceRepeatForMode,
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
  assert.equal(formatRepeatBadge('off', 1), null);
  assert.equal(formatRepeatBadge('off', 3), '3×');
  assert.equal(formatRepeatBadge('all', 5), '5×');
  assert.equal(formatRepeatBadge('all', 'infinite'), '1×');
  assert.equal(formatRepeatBadge('one', 3), '3×');
  assert.equal(formatRepeatBadge('one', 'infinite'), '∞');
  assert.deepEqual(coerceRepeatForMode('all', 'infinite', 3), { mode: 'all', count: 3 });
  assert.deepEqual(coerceRepeatForMode('off', 'infinite'), { mode: 'off', count: 1 });
  assert.deepEqual(coerceRepeatForMode('one', 'infinite'), { mode: 'one', count: 'infinite' });
  assert.deepEqual(coerceRepeatForMode('all', 5), { mode: 'all', count: 5 });
});

test('resolveCompletionWithRepeatCount plays each song N times across All, Off, and One', () => {
  // All mode with 5x plays track 0 five times total (4 replays), then advances to track 1
  for (let done = 0; done < 4; done += 1) {
    assert.deepEqual(
      resolveCompletionWithRepeatCount({ index: 0, queueLength: 3, mode: 'all', count: 5, repeatsDone: done }),
      { action: 'replay_current', nextIndex: 0, nextRepeatsDone: done + 1 },
    );
  }
  assert.deepEqual(
    resolveCompletionWithRepeatCount({ index: 0, queueLength: 3, mode: 'all', count: 5, repeatsDone: 4 }),
    { action: 'advance', nextIndex: 1, nextRepeatsDone: 0 },
  );
  // Last song in All mode with 5x plays 5 times then wraps back to index 0
  assert.deepEqual(
    resolveCompletionWithRepeatCount({ index: 2, queueLength: 3, mode: 'all', count: 5, repeatsDone: 4 }),
    { action: 'advance', nextIndex: 0, nextRepeatsDone: 0 },
  );
  // All mode with 1x advances once per song and wraps
  assert.deepEqual(
    resolveCompletionWithRepeatCount({ index: 2, queueLength: 3, mode: 'all', count: 1, repeatsDone: 0 }),
    { action: 'advance', nextIndex: 0, nextRepeatsDone: 0 },
  );

  // Off mode with 3x plays each song 3 times then advances, stopping after the last song
  assert.deepEqual(
    resolveCompletionWithRepeatCount({ index: 0, queueLength: 2, mode: 'off', count: 3, repeatsDone: 0 }),
    { action: 'replay_current', nextIndex: 0, nextRepeatsDone: 1 },
  );
  assert.deepEqual(
    resolveCompletionWithRepeatCount({ index: 0, queueLength: 2, mode: 'off', count: 3, repeatsDone: 2 }),
    { action: 'advance', nextIndex: 1, nextRepeatsDone: 0 },
  );
  assert.deepEqual(
    resolveCompletionWithRepeatCount({ index: 1, queueLength: 2, mode: 'off', count: 3, repeatsDone: 2 }),
    { action: 'stop', nextIndex: null, nextRepeatsDone: 0 },
  );

  // One mode with 3x plays current song 3 times total, then advances
  assert.deepEqual(
    resolveCompletionWithRepeatCount({ index: 1, queueLength: 4, mode: 'one', count: 3, repeatsDone: 0 }),
    { action: 'replay_current', nextIndex: 1, nextRepeatsDone: 1 },
  );
  assert.deepEqual(
    resolveCompletionWithRepeatCount({ index: 1, queueLength: 4, mode: 'one', count: 3, repeatsDone: 1 }),
    { action: 'replay_current', nextIndex: 1, nextRepeatsDone: 2 },
  );
  assert.deepEqual(
    resolveCompletionWithRepeatCount({ index: 1, queueLength: 4, mode: 'one', count: 3, repeatsDone: 2 }),
    { action: 'advance', nextIndex: 2, nextRepeatsDone: 0 },
  );
});

test('infinite repeat on single-track mode always replays the current song and never advances', () => {
  for (const done of [0, 1, 5, 50]) {
    const res = resolveCompletionWithRepeatCount({
      index: 2,
      queueLength: 6,
      mode: 'one',
      count: 'infinite',
      repeatsDone: done,
    });
    assert.equal(res.action, 'replay_current');
    assert.equal(res.nextIndex, 2);
  }
});
