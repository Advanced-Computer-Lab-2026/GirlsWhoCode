import test from 'node:test';
import assert from 'node:assert/strict';
import { createProposalService } from './proposalService.js';
import { ACTION_DEFINITIONS } from './actionContracts.js';

const id = n => n.toString(16).padStart(24, '0');
const context = { id: id(1), actor: 'advising_student', studentId: id(2), conversationId: id(3) };
const args = { termId: id(4), courseOfferingId: id(5), currentSlotId: id(6) };
const type = 'SUBMIT_SLOT_CHANGE_REQUEST';
const preview = { title: 'Submit request', summary: 'Submit a request, not a schedule change.', details: [{ label: 'Slot', value: 'Monday 2' }] };
function setup(overrides = {}, transactional = false) {
    let time = Date.parse('2026-12-06T12:00:00Z');
    let record;
    const matches = scope => record && Object.entries(scope).every(([k,v]) => record[k] === v);
    const store = {
        async create(data) { record = { _id: id(7), ...structuredClone(data) }; return structuredClone(record); },
        async findOwned(scope) { return matches(scope) ? structuredClone(record) : null; },
        async claim(scope, now) { if (matches(scope) && record.status === 'PENDING' && record.expiresAt > now) { record.status = 'REVALIDATING'; record.execution = { claimedAt: now }; return structuredClone(record); } return null; },
        async begin(scope, now, atomic = false) { if (matches(scope) && record.status === 'REVALIDATING' && record.expiresAt > now) { record.status = 'EXECUTING'; record.execution.startedAt = now; if (atomic) record.execution.atomic = true; return structuredClone(record); } return null; },
        async finish(scope, expected, status, execution) { if (matches(scope) && record.status === expected) { record.status = status; Object.assign(record.execution, execution); return structuredClone(record); } return null; },
        async markUncertain(scope, now) { if (matches(scope) && record.status === 'EXECUTING' && !record.execution.uncertainAt) { record.execution.uncertainAt = now; return structuredClone(record); } return null; },
        async expire(scope, now) { if (matches(scope) && record.status === 'PENDING' && record.expiresAt <= now) { record.status = 'EXPIRED'; return structuredClone(record); } return null; },
        async cancel(scope, now) { if (matches(scope) && record.status === 'PENDING' && record.expiresAt > now) { record.status = 'CANCELLED'; return structuredClone(record); } return null; },
    };
    const txSession = {};
    const domain = { writes: 0 };
    if (transactional) {
        store.transaction = async work => {
            const before = structuredClone(record); const oldWrites = domain.writes;
            try { return await work(txSession); }
            catch (error) { record = before; domain.writes = oldWrites; throw error; }
        };
        store.expireRevalidating = async (scope, now) => {
            if (matches(scope) && record.status === 'REVALIDATING' && record.expiresAt <= now) {
                record.status = 'EXPIRED'; return structuredClone(record);
            }
            return null;
        };
        store.reconcileInterrupted = async (scope, now) => {
            if (matches(scope) && record.status === 'EXECUTING' && record.execution?.atomic === true
                && record.execution.startedAt <= new Date(now.getTime() - 300000)) {
                record.status = 'FAILED'; record.execution.outcomeCode = 'EXECUTION_INTERRUPTED'; return structuredClone(record);
            }
            return null;
        };
    }
    const service = createProposalService({ store, clock: () => new Date(time), verifyConversation: async () => true, validatePreview: async () => preview, ...overrides });
    return { service, store, txSession, domain, propose: (input = {}) => service.propose({ context, type, args, ...input }), get record() { return record; }, advance: ms => { time += ms; } };
}
const rejectsCode = (promise, code) => assert.rejects(promise, e => e.code === code);

test('requires ownership and domain validation dependencies', () => assert.throws(() => createProposalService(), TypeError));
test('stores validated arguments and returns only pending preview', async () => {
    const s = setup(); const result = await s.propose();
    assert.equal(result.status, 'PENDING'); assert.equal(result.id, id(7));
    assert.equal(result.expiresAt, '2026-12-06T12:10:00.000Z');
    assert.deepEqual(s.record.args, args); assert.equal(s.record.ownerId, context.id);
    assert.equal(Object.hasOwn(result, 'args'), false);
});
test('rejects missing student identity', async () => { const s = setup(); await rejectsCode(s.propose({ context: { ...context, studentId: null } }), 'FORBIDDEN'); assert.equal(s.record, undefined); });
test('rejects unsupported role', async () => { const s = setup(); await rejectsCode(s.propose({ context: { ...context, actor: 'advisor' } }), 'FORBIDDEN'); });
test('rejects administrator action from student', async () => { const s = setup(); await rejectsCode(s.propose({ type: 'CREATE_ACADEMIC_TERM' }), 'FORBIDDEN'); });
test('rejects unknown action type', async () => { const s = setup(); await rejectsCode(s.propose({ type: 'DELETE_STUDENT' }), 'FORBIDDEN'); });
test('rejects injected student identity or replacement slot', async () => { const s = setup(); for (const extra of [{ studentId: id(99) }, { replacementSlotId: id(99) }]) await rejectsCode(s.propose({ args: { ...args, ...extra } }), 'VALIDATION_ERROR'); });
test('requires conversation ownership', async () => { const s = setup({ verifyConversation: async () => false }); await rejectsCode(s.propose(), 'NOT_FOUND'); assert.equal(s.record, undefined); });
test('domain rejection prevents proposal persistence', async () => { const s = setup({ validatePreview: async () => { throw new Error('not eligible'); } }); await assert.rejects(s.propose(), /not eligible/); assert.equal(s.record, undefined); });
test('malformed domain preview prevents persistence', async () => { const s = setup({ validatePreview: async () => ({ title: 'Incomplete' }) }); await assert.rejects(s.propose()); assert.equal(s.record, undefined); });
test('aborted request does not create proposal', async () => { const s = setup(); await assert.rejects(s.propose({ signal: AbortSignal.abort() })); assert.equal(s.record, undefined); });
test('reads current owned action', async () => { const s = setup(); const p = await s.propose(); assert.deepEqual(await s.service.read({ context, actionId: p.id }), p); });
test('blocks cross-owner, cross-conversation and changed-role lookup', async () => { const s = setup(); const p = await s.propose(); for (const change of [{ id: id(8) }, { conversationId: id(8) }, { actor: 'administrator' }, { studentId: id(8) }]) await rejectsCode(s.service.read({ context: { ...context, ...change }, actionId: p.id }), 'NOT_FOUND'); });
test('cancellation is idempotent', async () => { const s = setup(); const p = await s.propose(); for (let i = 0; i < 2; i++) assert.equal((await s.service.cancel({ context, actionId: p.id })).status, 'CANCELLED'); });
test('expired pending action becomes EXPIRED at deadline', async () => { const s = setup(); const p = await s.propose(); s.advance(600000); assert.equal((await s.service.read({ context, actionId: p.id })).status, 'EXPIRED'); await rejectsCode(s.service.cancel({ context, actionId: p.id }), 'ACTION_EXPIRED'); });
test('publication arguments require boolean and valid ID', () => { const schema = ACTION_DEFINITIONS.CHANGE_COURSE_PUBLICATION.schema; assert.equal(schema.safeParse({ offeringId: id(5), isPublished: true }).success, true); assert.equal(schema.safeParse({ offeringId: id(5), isPublished: 'true' }).success, false); });
test('withdrawal schema accepts only request ID', () => { const schema = ACTION_DEFINITIONS.WITHDRAW_SLOT_CHANGE_REQUEST.schema; assert.equal(schema.safeParse({ requestId: id(5) }).success, true); assert.equal(schema.safeParse({ requestId: id(5), studentId: id(2) }).success, false); });


test('confirmation without an execution handler fails closed', async () => {
    const s = setup(); const p = await s.propose();
    await rejectsCode(s.service.confirm({ context, actionId: p.id }), 'LLM_UNAVAILABLE');
    assert.equal(s.record.status, 'PENDING');
});
test('proposal does not execute and confirmation records verified outcome', async () => {
    let calls = 0;
    const s = setup({ executeAction: async input => { calls++; assert.deepEqual(input.args, args); assert.equal(input.context.id, context.id); assert.equal(input.actionId, id(7)); return { success: true, affectedRecordIds: [id(8)] }; } });
    const p = await s.propose(); assert.equal(calls, 0);
    const result = await s.service.confirm({ context, actionId: p.id });
    assert.equal(result.status, 'SUCCEEDED'); assert.equal(calls, 1);
    assert.equal(s.record.execution.outcomeCode, 'DOMAIN_CONFIRMED');
    assert.deepEqual(s.record.execution.affectedRecordIds, [id(8)]);
    assert.ok(s.record.execution.claimedAt instanceof Date); assert.ok(s.record.execution.finishedAt instanceof Date);
    assert.equal((await s.service.confirm({ context, actionId: p.id })).status, 'SUCCEEDED'); assert.equal(calls, 1);
});
test('concurrent confirmations execute at most once', async () => {
    let calls = 0; let release; let entered;
    const gate = new Promise(r => { release = r; }); const started = new Promise(r => { entered = r; });
    const s = setup({ executeAction: async () => { calls++; entered(); await gate; return { success: true, affectedRecordIds: [id(8)] }; } });
    const p = await s.propose(); const first = s.service.confirm({ context, actionId: p.id });
    await started;
    try { await rejectsCode(s.service.confirm({ context, actionId: p.id }), 'ACTION_CONFLICT'); await rejectsCode(s.service.cancel({ context, actionId: p.id }), 'ACTION_CONFLICT'); }
    finally { release(); }
    assert.equal((await first).status, 'SUCCEEDED'); assert.equal(calls, 1);
});
test('expired proposal cannot execute', async () => {
    const s = setup({ executeAction: async () => assert.fail('must not execute') }); const p = await s.propose(); s.advance(600000);
    await rejectsCode(s.service.confirm({ context, actionId: p.id }), 'ACTION_EXPIRED'); assert.equal(s.record.status, 'EXPIRED');
});
test('cancelled proposal cannot execute', async () => {
    const s = setup({ executeAction: async () => assert.fail('must not execute') }); const p = await s.propose(); await s.service.cancel({ context, actionId: p.id });
    await rejectsCode(s.service.confirm({ context, actionId: p.id }), 'ACTION_CONFLICT');
});
test('cross-owner confirmation cannot execute', async () => {
    const s = setup({ executeAction: async () => assert.fail('must not execute') }); const p = await s.propose();
    await rejectsCode(s.service.confirm({ context: { ...context, id: id(99) }, actionId: p.id }), 'NOT_FOUND'); assert.equal(s.record.status, 'PENDING');
});
test('failed domain revalidation blocks execution', async () => {
    let allowed = true;
    const s = setup({ validatePreview: async () => { if (!allowed) throw new Error('private detail'); return preview; }, executeAction: async () => assert.fail('must not execute') });
    const p = await s.propose(); allowed = false;
    assert.equal((await s.service.confirm({ context, actionId: p.id })).status, 'FAILED'); assert.equal(s.record.execution.outcomeCode, 'REVALIDATION_FAILED');
});
test('changed preview requires a fresh proposal', async () => {
    let changed = false;
    const s = setup({ validatePreview: async () => changed ? { ...preview, summary: 'Changed' } : preview, executeAction: async () => assert.fail('must not execute') });
    const p = await s.propose(); changed = true;
    assert.equal((await s.service.confirm({ context, actionId: p.id })).status, 'FAILED'); assert.equal(s.record.execution.outcomeCode, 'PREVIEW_CHANGED');
});
test('expiration during revalidation prevents execution', async () => {
    let expire = false; let s;
    s = setup({ validatePreview: async () => { if (expire) s.advance(600000); return preview; }, executeAction: async () => assert.fail('must not execute') });
    const p = await s.propose(); expire = true; assert.equal((await s.service.confirm({ context, actionId: p.id })).status, 'EXPIRED');
});
test('definite domain rejection records failure', async () => {
    const s = setup({ executeAction: async () => ({ success: false, noMutation: true }) }); const p = await s.propose();
    assert.equal((await s.service.confirm({ context, actionId: p.id })).status, 'FAILED'); assert.equal(s.record.execution.outcomeCode, 'DOMAIN_REJECTED');
});
test('uncertain exception leaves action claimed without retry', async () => {
    let calls = 0; const s = setup({ executeAction: async () => { calls++; throw new Error('secret'); } }); const p = await s.propose();
    await rejectsCode(s.service.confirm({ context, actionId: p.id }), 'ACTION_CONFLICT'); assert.equal(s.record.status, 'EXECUTING');
    await rejectsCode(s.service.confirm({ context, actionId: p.id }), 'ACTION_CONFLICT'); assert.equal(calls, 1);
});
test('malformed success cannot be reported as success', async () => {
    const s = setup({ executeAction: async () => ({ success: true, affectedRecordIds: [] }) }); const p = await s.propose();
    await rejectsCode(s.service.confirm({ context, actionId: p.id }), 'ACTION_CONFLICT'); assert.equal(s.record.status, 'EXECUTING');
});

 test('ambiguous execution records uncertainty without releasing claim', async () => {
    const s = setup({ executeAction: async () => { throw new Error('connection interrupted'); } });
    const p = await s.propose();
    await rejectsCode(s.service.confirm({ context, actionId: p.id }), 'ACTION_CONFLICT');
    assert.equal(s.record.status, 'EXECUTING');
    assert.ok(s.record.execution.uncertainAt instanceof Date);
    await rejectsCode(s.service.confirm({ context, actionId: p.id }), 'ACTION_CONFLICT');
});

test('direct cancellation at expiration records EXPIRED without a prior history read', async () => {
    const s = setup();
    const p = await s.propose();
    s.advance(600000);
    await rejectsCode(s.service.cancel({ context, actionId: p.id }), 'ACTION_EXPIRED');
    assert.equal(s.record.status, 'EXPIRED');
});


test('atomic execution passes the same session to domain and terminal audit', async () => {
    const s = setup({ executeAction: async input => {
        assert.equal(input.session, s.txSession); s.domain.writes++;
        return { success: true, affectedRecordIds: [id(8)] };
    } }, true);
    const finish = s.store.finish;
    s.store.finish = async (...args) => { assert.equal(args[4], s.txSession); return finish(...args); };
    const p = await s.propose();
    assert.equal((await s.service.confirm({ context, actionId: p.id })).status, 'SUCCEEDED');
    assert.equal(s.domain.writes, 1); assert.equal(s.record.execution.atomic, true);
});
test('terminal audit failure aborts simulated domain writes and leaves a recoverable claim', async () => {
    const s = setup({ executeAction: async () => { s.domain.writes++; return { success: true, affectedRecordIds: [id(8)] }; } }, true);
    s.store.finish = async () => { throw new Error('audit write failed'); };
    const p = await s.propose();
    await rejectsCode(s.service.confirm({ context, actionId: p.id }), 'ACTION_CONFLICT');
    assert.equal(s.domain.writes, 0); assert.equal(s.record.status, 'EXECUTING');
    s.advance(300000);
    assert.equal((await s.service.read({ context, actionId: p.id })).status, 'FAILED');
    assert.equal(s.record.execution.outcomeCode, 'EXECUTION_INTERRUPTED');
    assert.equal((await s.service.confirm({ context, actionId: p.id })).status, 'FAILED');
    assert.equal(s.domain.writes, 0);
});
test('definite rejection aborts transactional preparatory writes before recording failure', async () => {
    const s = setup({ executeAction: async () => { s.domain.writes++; return { success: false, noMutation: true }; } }, true);
    const p = await s.propose();
    assert.equal((await s.service.confirm({ context, actionId: p.id })).status, 'FAILED');
    assert.equal(s.domain.writes, 0); assert.equal(s.record.execution.outcomeCode, 'DOMAIN_REJECTED');
});
test('lost commit response replays verified terminal record without another domain execution', async () => {
    const s = setup({ executeAction: async () => { s.domain.writes++; return { success: true, affectedRecordIds: [id(8)] }; } }, true);
    const tx = s.store.transaction;
    s.store.transaction = async work => { await tx(work); throw new Error('commit reply lost'); };
    const p = await s.propose();
    assert.equal((await s.service.confirm({ context, actionId: p.id })).status, 'SUCCEEDED');
    assert.equal((await s.service.confirm({ context, actionId: p.id })).status, 'SUCCEEDED');
    assert.equal(s.domain.writes, 1);
});
test('expired interrupted revalidation is reconciled without executing', async () => {
    const s = setup({ executeAction: async () => assert.fail('must not execute') }, true);
    const p = await s.propose();
    await s.store.claim({ _id: p.id }, new Date('2026-12-06T12:00:00Z'));
    s.advance(600000);
    assert.equal((await s.service.read({ context, actionId: p.id })).status, 'EXPIRED');
    await rejectsCode(s.service.confirm({ context, actionId: p.id }), 'ACTION_EXPIRED');
});
test('legacy non-atomic uncertain execution stays locked after reconciliation cutoff', async () => {
    const s = setup({ executeAction: async () => assert.fail('must not execute') }, true);
    const p = await s.propose(); const time = new Date('2026-12-06T12:00:00Z');
    await s.store.claim({ _id: p.id }, time); await s.store.begin({ _id: p.id }, time, false);
    s.advance(600000);
    assert.equal((await s.service.read({ context, actionId: p.id })).status, 'EXECUTING');
    await rejectsCode(s.service.confirm({ context, actionId: p.id }), 'ACTION_CONFLICT');
});
