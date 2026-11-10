import test from 'node:test';
import assert from 'node:assert/strict';
import { fromAdvisorView, toAdvisorView } from './advisorView.js';

test('one Advisor filter represents all, mine, and any named advisor', () => {
  const id = '0123456789abcdef01234567';
  assert.equal(toAdvisorView({ scope: 'all', advisorId: '' }), '');
  assert.equal(toAdvisorView({ scope: 'mine', advisorId: '' }), 'mine');
  assert.equal(toAdvisorView({ scope: 'all', advisorId: id }), `advisor:${id}`);
  assert.deepEqual(fromAdvisorView(''), { scope: 'all', advisorId: '' });
  assert.deepEqual(fromAdvisorView('mine'), { scope: 'mine', advisorId: '' });
  assert.deepEqual(fromAdvisorView(`advisor:${id}`), { scope: 'all', advisorId: id });
  assert.deepEqual(fromAdvisorView('advisor:not-an-id'), { scope: 'all', advisorId: '' });
});
