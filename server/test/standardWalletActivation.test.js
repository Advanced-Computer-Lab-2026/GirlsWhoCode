import test from 'node:test';
import assert from 'node:assert/strict';
import { activateStandardWallet } from '../src/services/req92SharedWalletRuntime.js';

test('standard wallet never activates on a substituted database connection', async () => {
  await assert.rejects(activateStandardWallet({ readyState: 1 }),
    /active application database connection/);
});

test('standard wallet refuses an unavailable database rather than allowing unverified debits', async () => {
  await assert.rejects(activateStandardWallet({ readyState: 0 }),
    /active application database connection/);
});
