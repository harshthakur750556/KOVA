import test from 'node:test';
import assert from 'node:assert/strict';
import { validateFeedbackPayload, FEEDBACK_CATEGORIES } from './feedback';

test('validateFeedbackPayload accepts valid 1-5 star ratings and trims message/alias', () => {
  const res = validateFeedbackPayload({
    rating: 5,
    category: 'Design',
    message: '   Glassmorphism hero and animated cat look awesome!   ',
    senderAlias: '  listener_99  ',
  });
  assert.equal(res.ok, true);
  if (res.ok) {
    assert.equal(res.data.rating, 5);
    assert.equal(res.data.category, 'Design');
    assert.equal(res.data.message, 'Glassmorphism hero and animated cat look awesome!');
    assert.equal(res.data.senderAlias, 'listener_99');
  }
});

test('validateFeedbackPayload defaults unknown categories and empty alias safely', () => {
  const res = validateFeedbackPayload({
    rating: 4,
    category: 'UnknownCategory',
    message: 'Smooth streaming playback',
    senderAlias: '',
  });
  assert.equal(res.ok, true);
  if (res.ok) {
    assert.equal(res.data.category, FEEDBACK_CATEGORIES[0]);
    assert.equal(res.data.senderAlias, 'Anonymous Listener');
  }
});

test('validateFeedbackPayload rejects out-of-range stars or short messages', () => {
  const badRating = validateFeedbackPayload({ rating: 6, category: 'Experience', message: 'Nice app' });
  assert.equal(badRating.ok, false);

  const zeroRating = validateFeedbackPayload({ rating: 0, category: 'Experience', message: 'Nice app' });
  assert.equal(zeroRating.ok, false);

  const shortMsg = validateFeedbackPayload({ rating: 5, category: 'Experience', message: 'ok' });
  assert.equal(shortMsg.ok, false);
});
