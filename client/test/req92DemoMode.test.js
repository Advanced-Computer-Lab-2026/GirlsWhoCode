import test from 'node:test';
import assert from 'node:assert/strict';
import { canConfirmReq92Demo } from '../src/features/extra-hours-payment/req92DemoMode.js';

const ready = { status: 'READY', demoExecutionEnabled: true, readyForConfirmation: true, installmentAvailable: true };
test('demo confirmation needs dev demo mode and complete backend readiness', () => {
  const env = { DEV: true, MODE: 'req92-demo' };
  assert.equal(canConfirmReq92Demo(env, ready), true);
  for (const change of [{ DEV: false }, { MODE: 'production' }, { MODE: 'development' }]) {
    assert.equal(canConfirmReq92Demo({ ...env, ...change }, ready), false);
  }
  for (const change of [{ status: 'BLOCKED' }, { demoExecutionEnabled: false }, { readyForConfirmation: false }, { installmentAvailable: false }]) {
    assert.equal(canConfirmReq92Demo(env, { ...ready, ...change }), false);
  }
});
