import test from 'node:test';
import assert from 'node:assert/strict';
import { probationWarningConfig as config, isSafeProbationRetry as retry } from '../src/services/probationWarningRuntimePolicy.js';
test('live operation enabled by default', () => assert.equal(config({}).mode, 'live'));
test('explicit disable and automated test environment', () => {
  assert.equal(config({ PROBATION_WARNINGS_ENABLED: 'false' }).mode, undefined);
  assert.equal(config({ NODE_ENV: 'test' }).mode, undefined);
});
test('redirect without student does not run', () => assert.equal(config({ EMAIL_TEST_RECIPIENT: 'test@example.com' }).mode, undefined));
test('scoped test configuration', () => assert.deepEqual(config({ EMAIL_TEST_RECIPIENT: 'test@example.com', PROBATION_WARNING_TEST_STUDENT: '64-20002' }), { mode: 'test', studentNumber: '64-20002' }));
test('production redirect blocked', () => assert.equal(config({ NODE_ENV: 'production', EMAIL_TEST_RECIPIENT: 'test@example.com', PROBATION_WARNING_TEST_STUDENT: '64-20002' }).mode, undefined));
test('scope without redirect does not run', () => assert.equal(config({ PROBATION_WARNING_TEST_STUDENT: '64-20002' }).mode, undefined));
test('known pre-submission failures can retry', () => { assert.equal(retry({ code:'EAUTH' }), true); assert.equal(retry({ code:'EENVELOPE', command:'RCPT TO' }), true); });
test('ambiguous submission failures cannot retry', () => { assert.equal(retry({ code:'ETIMEDOUT', command:'DATA' }), false); assert.equal(retry({ code:'ESOCKET' }), false); });

test('dual evaluation requires explicit database and recipient, rejects production and single scope', () => {
  const env = { PROBATION_WARNING_DUAL_TEST: 'true', EMAIL_TEST_RECIPIENT: 'test@example.com', PROBATION_WARNING_EVAL_DB: 'final_eval' };
  assert.equal(config(env).mode, 'dual');
  assert.equal(config({ ...env, NODE_ENV: 'production' }).mode, undefined);
  assert.equal(config({ ...env, PROBATION_WARNING_EVAL_DB: '' }).mode, undefined);
  assert.equal(config({ ...env, PROBATION_WARNING_TEST_STUDENT: '1' }).mode, undefined);
});

test('dual routes independent and identical address is sent once', async () => {
  const { probationWarningDeliveries, evaluationWarningFilter } = await import('../src/services/probationWarningRuntimePolicy.js');
  const cfg = { mode: 'dual', recipient: 'test@example.com' };
  assert.deepEqual(probationWarningDeliveries(cfg, 'student@example.com'), [{ mode: 'evaluation-student', route: 'saved' }, { mode: 'test', route: 'test' }]);
  assert.equal(probationWarningDeliveries(cfg, 'TEST@example.com').length, 1);
  assert.equal(evaluationWarningFilter.mode.$in.includes('live'), false);
  assert.equal(evaluationWarningFilter.status.$in.includes('sending'), false);
});
