import test from 'node:test';
import assert from 'node:assert/strict';
import { auditEvent } from './auditService.js';
import { createActionStore } from './actionStore.js';

const at = new Date('2026-12-06T12:00:00Z');
const id = '000000000000000000000001';
const scope = { _id: id, ownerId: id, conversationId: id, actor: 'administrator', studentId: null };
function fixture() {
    const calls = [];
    const model = {
        async create(record) { calls.push({ record }); return { toObject: () => record }; },
        findOneAndUpdate(filter, update, options) { calls.push({ filter, update, options }); return { lean: async () => null }; },
    };
    return { store: createActionStore({ model }), calls };
}

test('audit event contains only bounded metadata', () => {
    assert.deepEqual(auditEvent('SUCCEEDED', 'DOMAIN_CONFIRMED', at, [id]), { status: 'SUCCEEDED', code: 'DOMAIN_CONFIRMED', at, affectedRecordIds: [id] });
});
test('success requires a verified record reference', () => assert.throws(() => auditEvent('SUCCEEDED', 'DOMAIN_CONFIRMED', at), TypeError));
test('failed outcomes cannot carry affected record references', () => assert.throws(() => auditEvent('FAILED', 'DOMAIN_REJECTED', at, [id]), TypeError));
test('rejects invalid event codes, dates and record references', () => {
    for (const args of [['FAILED', 'raw error', at], ['PENDING', 'PROPOSED', new Date(NaN)], ['SUCCEEDED', 'DOMAIN_CONFIRMED', at, ['bad']]]) assert.throws(() => auditEvent(...args), TypeError);
});
test('proposal and initial audit event are stored in one create', async () => {
    const { store, calls } = fixture();
    await store.create({ ...scope, status: 'PENDING' }, at);
    assert.deepEqual(calls[0].record.auditEvents, [auditEvent('PENDING', 'PROPOSED', at)]);
});
test('claim and execution-start audit events share the scoped atomic update', async () => {
    const { store, calls } = fixture();
    await store.claim(scope, at); await store.begin(scope, at);
    assert.deepEqual(calls[0].filter, { ...scope, status: 'PENDING', expiresAt: { $gt: at } });
    assert.equal(calls[0].update.$set.status, 'REVALIDATING');
    assert.deepEqual(calls[0].update.$push.auditEvents, auditEvent('REVALIDATING', 'CONFIRMED', at));
    assert.equal(calls[1].filter.status, 'REVALIDATING');
    assert.equal(calls[1].update.$set.status, 'EXECUTING');
    assert.deepEqual(calls[1].update.$push.auditEvents, auditEvent('EXECUTING', 'EXECUTION_STARTED', at));
});
test('verified result and terminal audit event are written together', async () => {
    const { store, calls } = fixture();
    await store.finish(scope, 'EXECUTING', 'SUCCEEDED', { finishedAt: at, outcomeCode: 'DOMAIN_CONFIRMED', affectedRecordIds: [id] });
    assert.equal(calls[0].filter.status, 'EXECUTING');
    assert.equal(calls[0].update.$set.status, 'SUCCEEDED');
    assert.deepEqual(calls[0].update.$set['execution.affectedRecordIds'], [id]);
    assert.deepEqual(calls[0].update.$push.auditEvents, auditEvent('SUCCEEDED', 'DOMAIN_CONFIRMED', at, [id]));
});
test('definite rejection records failure without affected records', async () => {
    const { store, calls } = fixture();
    await store.finish(scope, 'REVALIDATING', 'FAILED', { finishedAt: at, outcomeCode: 'PREVIEW_CHANGED', affectedRecordIds: [] });
    assert.deepEqual(calls[0].update.$push.auditEvents, auditEvent('FAILED', 'PREVIEW_CHANGED', at));
});
test('cancellation and expiration are conditional audited transitions', async () => {
    const { store, calls } = fixture(); await store.cancel(scope, at); await store.expire(scope, at);
    assert.deepEqual(calls[0].filter, { ...scope, status: 'PENDING', expiresAt: { $gt: at } });
    assert.deepEqual(calls[0].update.$push.auditEvents, auditEvent('CANCELLED', 'USER_CANCELLED', at));
    assert.deepEqual(calls[1].filter, { ...scope, status: 'PENDING', expiresAt: { $lte: at } });
    assert.deepEqual(calls[1].update.$push.auditEvents, auditEvent('EXPIRED', 'ACTION_EXPIRED', at));
});
test('uncertain event is recorded at most once and does not unlock execution', async () => {
    const { store, calls } = fixture(); await store.markUncertain(scope, at);
    assert.deepEqual(calls[0].filter, { ...scope, status: 'EXECUTING', 'execution.uncertainAt': { $exists: false } });
    assert.deepEqual(calls[0].update.$set, { 'execution.uncertainAt': at });
    assert.deepEqual(calls[0].update.$push.auditEvents, auditEvent('EXECUTING', 'OUTCOME_UNCERTAIN', at));
});
