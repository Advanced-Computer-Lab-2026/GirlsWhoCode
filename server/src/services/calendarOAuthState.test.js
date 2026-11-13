import test from 'node:test';
import assert from 'node:assert/strict';
import { assertCalendarOAuthState } from './calendarOAuthState.js';

const expected = { state: 'cryptographically-random-state', verifier: 'server-secret-verifier', studentId: 'student-1', createdAt: 10_000 };

test('OAuth state is bound to the right student, nonce and lifetime', () => {
  assert.doesNotThrow(() => assertCalendarOAuthState({ expected, actualState: expected.state, studentId: 'student-1', now: 10_500 }));
  for (const options of [
    { actualState: 'wrong' }, { studentId: 'student-2' }, { now: 10_000 + 600_001 },
    { now: 9_999 }, { expected: undefined }, { actualState: undefined },
  ]) assert.throws(() => assertCalendarOAuthState({ expected, actualState: expected.state, studentId: 'student-1', now: 10_500, ...options }), { code: 'OAUTH_STATE_INVALID' });
});
