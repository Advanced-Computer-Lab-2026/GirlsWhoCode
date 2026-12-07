import test from 'node:test';
import assert from 'node:assert/strict';
import { createHistoryPermissionCheck } from './permission.js';
test('dispatches action and read permissions without falling back after denial', async () => {
    const calls = [];
    const check = createHistoryPermissionCheck({ actionResource: 'action',
        revalidateAction: async () => { calls.push('action'); return false; },
        revalidateRead: async () => { calls.push('read'); return true; } });
    assert.equal(await check({ reference: { resource: 'action' } }), false);
    assert.deepEqual(calls, ['action']);
    assert.equal(await check({ reference: { resource: 'schedule' } }), true);
    assert.deepEqual(calls, ['action', 'read']);
});
test('permission dispatch fails closed on exceptions and nonboolean responses', async () => {
    const check = createHistoryPermissionCheck({ actionResource: 'action',
        revalidateAction: async () => { throw Error('unavailable'); }, revalidateRead: async () => ({ allowed: true }) });
    assert.equal(await check({ reference: { resource: 'action' } }), false);
    assert.equal(await check({ reference: { resource: 'schedule' } }), false);
    assert.equal(await check({}), false);
});
