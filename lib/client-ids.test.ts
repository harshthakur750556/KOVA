import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getOrCreateClientSessionId,
  getOrCreateVisitorId,
  isValidClientId,
} from './client-ids';

test('isValidClientId validates safe identifier bounds and characters', () => {
  assert.equal(isValidClientId('ks_abc12345'), true);
  assert.equal(isValidClientId('kv_test-99_xyz'), true);
  assert.equal(isValidClientId('short'), false);
  assert.equal(isValidClientId('bad id with spaces'), false);
  assert.equal(isValidClientId(null), false);
  assert.equal(isValidClientId('a'.repeat(129)), false);
});

test('server-side calls return deterministic non-browser defaults without throwing', () => {
  assert.equal(getOrCreateClientSessionId(), 'server-session');
  assert.equal(getOrCreateVisitorId(), 'server-visitor');
});
