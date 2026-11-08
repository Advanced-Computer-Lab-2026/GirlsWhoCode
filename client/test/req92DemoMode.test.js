import test from 'node:test';
import assert from 'node:assert/strict';
import { canConfirmReq92, canConfirmReq92Demo } from '../src/features/extra-hours-payment/req92DemoMode.js';

const ready = { status: 'READY', demoExecutionEnabled: true, readyForConfirmation: true, installmentAvailable: true };
test('normal UI requires explicit server activation and complete installment readiness', () => {
  assert.equal(canConfirmReq92(ready), false);
  assert.equal(canConfirmReq92({ ...ready, confirmationEnabled: true }), true);
  for (const change of [{ confirmationEnabled: false }, { readyForConfirmation: false }, { installmentAvailable: false }, { status: 'INELIGIBLE' }]) {
    assert.equal(canConfirmReq92({ ...ready, confirmationEnabled: true, ...change }), false);
  }
});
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
