import test from 'node:test';
import assert from 'node:assert/strict';
import { affectsProbationEligibility, createProbationCheckQueue } from '../src/services/probationWarningTrigger.js';

test('detects nested history changes, replacement and insert', () => {
  assert.equal(affectsProbationEligibility({ operationType: 'update', updateDescription: { updatedFields: { 'academicStandingHistory.1.standing': 'probation' } } }), true);
  assert.equal(affectsProbationEligibility({ operationType: 'replace' }), true);
  assert.equal(affectsProbationEligibility({ operationType: 'insert' }), true);
});
test('detects removed and truncated history and current standing changes', () => {
  for (const updateDescription of [{ removedFields: ['academicStandingHistory'] }, { truncatedArrays: [{ field: 'academicStandingHistory', newSize: 1 }] }, { updatedFields: { academicStanding: 'probation' } }]) {
    assert.equal(affectsProbationEligibility({ operationType: 'update', updateDescription }), true);
  }
});
test('ignores unrelated schedule updates', () => {
  assert.equal(affectsProbationEligibility({ operationType: 'update', updateDescription: { updatedFields: { workflowStatus: 'processed', updatedAt: new Date() } } }), false);
});
test('changes during a check request one follow-up without overlap', async () => {
  let release, calls = 0;
  const gate = new Promise(resolve => { release = resolve; });
  const queue = createProbationCheckQueue(async () => { calls++; if (calls === 1) await gate; }, assert.fail);
  const first = queue.request();
  await Promise.resolve();
  queue.request(); queue.request();
  assert.equal(calls, 1);
  release(); await first;
  assert.equal(calls, 2);
});
test('failed check does not disable future requests', async () => {
  let calls = 0, errors = 0;
  const queue = createProbationCheckQueue(async () => { if (++calls === 1) throw Error('failed'); }, () => errors++);
  await queue.request(); await queue.request();
  assert.equal(calls, 2); assert.equal(errors, 1);
});
test('stopping suppresses subsequent requests', async () => {
  let calls = 0;
  const queue = createProbationCheckQueue(async () => { calls++; }, assert.fail);
  queue.stop(); await queue.request(); assert.equal(calls, 0);
});
