import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import mongoose from 'mongoose';
import { AcademicTerm } from '../src/models/AcademicTerm.js';
import { User } from '../src/models/User.js';
import { MochiConversation } from '../src/models/MochiConversation.js';
import { MochiPendingAction } from '../src/models/MochiPendingAction.js';
import { createChatRequestStore, requestIdentity } from '../src/features/mochi/chat/requestStore.js';
import { createActionRuntime } from '../src/features/mochi/actions/runtime.js';
import { createActionStore } from '../src/features/mochi/actions/actionStore.js';
import { createAdminActionHandlers } from '../src/features/mochi/actions/adminActions.js';

const enabled = process.env.MOCHI_RUN_DISPOSABLE_TESTS === 'yes';

test('Mochi real replica-set transaction integrity', { skip: !enabled }, async t => {
    const dbName = `mochi_test_${randomUUID().replaceAll('-', '')}`;
    const uri = `mongodb://127.0.0.1:27098/${dbName}?directConnection=true&replicaSet=gwc-mochi-isolated`;
    const probe = new mongoose.mongo.MongoClient(uri, { serverSelectionTimeoutMS: 5000 });
    try {
        const hello = await probe.db('admin').command({ hello: 1 });
        assert.equal(hello.setName, 'gwc-mochi-isolated');
        assert.equal(hello.isWritablePrimary, true);
    } finally { await probe.close(); }
    await mongoose.connect(uri, { serverSelectionTimeoutMS: 5000 });
    t.after(async () => {
        try {
            assert.equal(mongoose.connection.name, dbName);
            await mongoose.connection.dropDatabase();
        } finally { await mongoose.disconnect(); }
    });
    await Promise.all([AcademicTerm, User, MochiConversation, MochiPendingAction].map(m => m.init()));
    async function identity() {
        const id = new mongoose.Types.ObjectId();
        await User.collection.insertOne({ _id: id, fullName: 'Mochi fixture administrator',
            normalizedEmail: `${id}@example.test`, email: `${id}@example.test`, role: 'ADMINISTRATOR', accountStatus: 'ACTIVE' });
        const conversation = await MochiConversation.create({ ownerId: id });
        return { id: String(id), actor: 'administrator', conversationId: String(conversation._id) };
    }
    const context = await identity();
    const other = await identity();
    await t.test('different request IDs cannot run concurrently in one conversation', async () => {
        const store = createChatRequestStore();
        const first = requestIdentity({ context, requestId: 'first', message: 'Hello' });
        const second = requestIdentity({ context, requestId: 'second', message: 'Next' });
        const results = await Promise.allSettled([store.claim(first), store.claim(second)]);
        assert.equal(results.filter(r => r.status === 'fulfilled').length, 1);
        assert.equal(results.find(r => r.status === 'rejected').reason.code, 'CONVERSATION_BUSY');
        const winner = results.find(r => r.status === 'fulfilled').value.record;
        const loser = winner._id === first._id ? second : first;
        await store.finish(winner._id, 'SUCCEEDED');
        assert.equal((await store.claim(loser)).acquired, true);
        await store.finish(loser._id, 'SUCCEEDED');
        assert.equal((await store.claim(first)).acquired, false);
    });
    const runtime = createActionRuntime();
    const argsFor = y => ({ academicYear: `${y}/${y + 1}`, season: 'WINTER',
        registrationStartDate: `${y}-09-01`, registrationEndDate: `${y}-09-10`,
        termStartDate: `${y}-09-15`, termEndDate: `${y + 1}-01-31`,
        teachingStartDate: `${y}-09-15`, teachingEndDate: `${y + 1}-01-15`,
        advisingDeadline: `${y}-09-08`, wholeScheduleSwapDeadline: `${y}-09-09` });
    const propose = (r, y) => r.service.propose({ context, type: 'CREATE_ACADEMIC_TERM', args: argsFor(y) });
    const confirm = (r, p, actor = context) => r.service.confirm({ context: actor, actionId: p.id });
    const count = (y, session) => {
        const q = AcademicTerm.countDocuments({ academicYear: argsFor(y).academicYear, season: 'WINTER' });
        return session ? q.session(session) : q;
    };
    const record = p => MochiPendingAction.findById(p.id).lean();
    await t.test('proposal is read-only; concurrent confirmations commit exactly one term and audit', async () => {
        const p = await propose(runtime, 2030);
        assert.equal(await count(2030), 0);
        const results = await Promise.allSettled([confirm(runtime, p), confirm(runtime, p)]);
        assert.ok(results.some(r => r.status === 'fulfilled' && r.value.status === 'SUCCEEDED'));
        for (const r of results) if (r.status === 'rejected') assert.equal(r.reason.code, 'ACTION_CONFLICT');
        assert.equal(await count(2030), 1);
        const row = await record(p);
        const term = await AcademicTerm.findOne({ academicYear: '2030/2031' }).lean();
        assert.equal(row.status, 'SUCCEEDED');
        const success = row.auditEvents.filter(e => e.code === 'DOMAIN_CONFIRMED');
        assert.equal(success.length, 1);
        assert.deepEqual(success[0].affectedRecordIds, [String(term._id)]);
        assert.equal((await confirm(runtime, p)).status, 'SUCCEEDED');
        assert.equal(await count(2030), 1);
    });
    await t.test('failure after real domain and terminal audit writes rolls both back', async () => {
        const store = createActionStore();
        let reached = false;
        const fault = createActionRuntime({ store: { ...store, async finish(...params) {
            const [,, status,, session] = params;
            const result = await store.finish(...params);
            if (status === 'SUCCEEDED') {
                assert.ok(session?.inTransaction());
                assert.equal(await count(2031, session), 1);
                assert.equal(result.status, 'SUCCEEDED');
                reached = true;
                throw new Error('Injected failure after terminal audit write');
            }
            return result;
        } } });
        const p = await propose(fault, 2031);
        await assert.rejects(confirm(fault, p), { status: 503, code: 'ACTION_CONFLICT' });
        assert.equal(reached, true);
        assert.equal(await count(2031), 0);
        const row = await record(p);
        assert.equal(row.status, 'EXECUTING');
        assert.equal(row.auditEvents.some(e => e.code === 'DOMAIN_CONFIRMED'), false);
        assert.ok(row.auditEvents.some(e => e.code === 'OUTCOME_UNCERTAIN'));
        await assert.rejects(confirm(fault, p), { code: 'ACTION_CONFLICT' });
        assert.equal(await count(2031), 0);
    });
    await t.test('domain exception after actual term insertion rolls back', async () => {
        const admin = createAdminActionHandlers();
        let reached = false;
        const fault = createActionRuntime({ admin: { ...admin, async execute(input) {
            const result = await admin.execute(input);
            assert.equal(result.success, true);
            assert.equal(await count(2032, input.session), 1);
            reached = true;
            throw new Error('Injected domain exception');
        } } });
        const p = await propose(fault, 2032);
        await assert.rejects(confirm(fault, p), { status: 503, code: 'ACTION_CONFLICT' });
        assert.equal(reached, true);
        assert.equal(await count(2032), 0);
        assert.equal((await record(p)).status, 'EXECUTING');
    });
    await t.test('cancelled proposal cannot mutate', async () => {
        const p = await propose(runtime, 2033);
        assert.equal((await runtime.service.cancel({ context, actionId: p.id })).status, 'CANCELLED');
        await assert.rejects(confirm(runtime, p), { code: 'ACTION_CONFLICT' });
        assert.equal(await count(2033), 0);
    });
    await t.test('expired proposal cannot mutate', async () => {
        const p = await propose(runtime, 2034);
        // Fixture-only direct update: avoid waiting ten minutes for expiry.
        await MochiPendingAction.collection.updateOne({ _id: new mongoose.Types.ObjectId(p.id) },
            { $set: { expiresAt: new Date(0) } });
        await assert.rejects(confirm(runtime, p), { code: 'ACTION_EXPIRED' });
        assert.equal((await record(p)).status, 'EXPIRED');
        assert.equal(await count(2034), 0);
    });
    await t.test('another administrator and an owner with a revoked role cannot confirm', async () => {
        const p = await propose(runtime, 2035);
        await assert.rejects(confirm(runtime, p, other), { code: 'NOT_FOUND' });
        await User.collection.updateOne({ _id: new mongoose.Types.ObjectId(context.id) }, { $set: { role: 'COORDINATOR' } });
        await assert.rejects(confirm(runtime, p), { code: 'NOT_FOUND' });
        assert.equal((await record(p)).status, 'PENDING');
        assert.equal(await count(2035), 0);
    });
});
