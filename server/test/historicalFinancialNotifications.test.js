import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import mongoose from 'mongoose';
import { Student } from '../src/models/Student.js';
import { User } from '../src/models/User.js';
import { Notification } from '../src/models/Notification.js';
import { StudentWallet } from '../src/models/StudentWallet.js';
import { ExtraHoursRequest } from '../src/models/ExtraHoursRequest.js';
import { ExtraHoursFinancialRecord } from '../src/models/ExtraHoursFinancialRecord.js';
import { InstallmentDeferredCharge } from '../src/models/InstallmentDeferredCharge.js';
import { Schedule } from '../src/models/Schedule.js';
import { notifyStudentEvent, notifyAssignedAdvisor } from '../src/services/workflowNotificationService.js';
import { reverseExtraHoursFinancialRecord } from '../src/services/extraHoursFinancialReversalService.js';

const id = n => String(n).padStart(24, '0');
const studentId = id(1), userId = id(2), staffId = id(3), requestId = id(4), recordId = id(5), walletId = id(6), chargeId = id(7);
const at = new Date('2026-11-11T10:00:00Z');
const args = { actor: { actor: 'coordinator', id: staffId }, recordId, reason: 'Eligible cancelled request.', now: () => at };

// No connection, fixture provisioning or real records. These transaction snapshots
// verify application rollback/error propagation, not MongoDB engine behaviour.
function fixture(t, options = {}) {
    t.mock.method(mongoose, 'connect', () => assert.fail('Database connections forbidden'));
    t.mock.method(mongoose.Connection.prototype, 'openUri', () => assert.fail('Database connections forbidden'));
    const deferred = options.deferred === true;
    let state = {
        wallet: { _id: walletId, studentId, balance: 30 },
        request: { _id: requestId, studentId, academicTermId: id(8), requestStatus: options.requestStatus ?? 'CANCELLED',
            settlementStatus: deferred ? 'DEFERRED_TO_NEXT_INSTALLMENT' : 'PAID', statusHistory: [] },
        charge: { _id: chargeId, studentId, status: 'OUTSTANDING' }, records: [], notices: [],
    };
    const owner = { _id: studentId, userId: options.ownerUserId === undefined ? userId : options.ownerUserId,
        studentType: options.studentType ?? 'NORMAL' };
    let commits = 0, ended = 0;
    const session = {
        async withTransaction(callback) {
            const before = structuredClone(state);
            try {
                if (options.retry) { await callback(); state = structuredClone(before); }
                const result = await callback();
                if (options.commitFailure) throw new Error('commit failed');
                commits++; return result;
            } catch (error) { state = before; throw error; }
        },
        async endSession() { ended++; },
    };
    t.mock.method(mongoose, 'startSession', async () => session);
    function query(get) {
        return { select() { return this; }, limit() { return this; }, session(actual) { assert.equal(actual, session); return this; },
            lean: async () => get(), then: (resolve, reject) => Promise.resolve(get()).then(resolve, reject) };
    }
    const checkOptions = options => assert.equal(options.session, session);
    t.mock.method(ExtraHoursFinancialRecord, 'findById', value => {
        assert.equal(value, recordId);
        return query(() => ({ _id: recordId, studentId, extraHoursRequestId: requestId, status: 'SUCCEEDED', amount: 10,
            recordType: deferred ? 'DEFERRED_CHARGE' : 'PAYMENT_ATTEMPT',
            settlementOption: deferred ? 'NEXT_UNIVERSITY_INSTALLMENT' : 'WALLET', deferredChargeReference: deferred ? chargeId : null }));
    });
    t.mock.method(ExtraHoursFinancialRecord, 'findOne', filter => {
        assert.equal(filter.reversesRecordId, recordId);
        return query(() => state.records.find(r => r.reversesRecordId === recordId) ?? null);
    });
    t.mock.method(ExtraHoursFinancialRecord, 'create', async ([record], options) => {
        checkOptions(options);
        assert.equal(record.studentId, studentId); assert.equal(record.reversesRecordId, recordId); assert.equal(record.amount, 10);
        state.records.push({ ...record, _id: id(9) }); return [state.records.at(-1)];
    });
    t.mock.method(ExtraHoursRequest, 'findOne', filter => {
        assert.deepEqual(filter, { _id: requestId, studentId }); return query(() => state.request);
    });
    t.mock.method(ExtraHoursRequest, 'updateOne', async (filter, update, options) => {
        checkOptions(options); assert.equal(filter.studentId, studentId); assert.equal(filter.requestStatus, 'CANCELLED');
        assert.equal(filter.settlementStatus, state.request.settlementStatus);
        Object.assign(state.request, update.$set); state.request.statusHistory.push(update.$push.statusHistory);
        return { modifiedCount: 1 };
    });
    t.mock.method(Schedule, 'findOne', filter => { assert.equal(filter.studentId, studentId); return query(() => null); });
    t.mock.method(StudentWallet, 'findOne', filter => { assert.deepEqual(filter, { studentId }); return query(() => ({ ...state.wallet })); });
    t.mock.method(StudentWallet, 'updateOne', async (filter, update, options) => {
        checkOptions(options); assert.equal(filter.studentId, studentId); assert.equal(filter.balance, state.wallet.balance);
        state.wallet.balance = update.$set.balance; return { modifiedCount: 1 };
    });
    t.mock.method(InstallmentDeferredCharge, 'findOne', filter => {
        assert.equal(filter.studentId, studentId); assert.equal(filter.extraHoursRequestId, requestId);
        assert.equal(filter.status, 'OUTSTANDING'); return query(() => ({ ...state.charge }));
    });
    t.mock.method(InstallmentDeferredCharge, 'updateOne', async (filter, update, options) => {
        checkOptions(options); assert.equal(filter._id, chargeId); assert.equal(filter.status, 'OUTSTANDING');
        Object.assign(state.charge, update.$set); return { modifiedCount: 1 };
    });
    const ownerLookup = t.mock.method(Student, 'findOne', filter => {
        assert.equal(filter._id, studentId);
        const matchesType = typeof filter.studentType === 'string' ? owner.studentType === filter.studentType : filter.studentType.$in.includes(owner.studentType);
        return query(() => options.missingStudent || !matchesType ? null : owner);
    });
    const recipientLookup = t.mock.method(User, 'findOne', filter => {
        assert.deepEqual(filter, { _id: userId, role: 'STUDENT' });
        return query(() => options.missingUser || (options.userRole && options.userRole !== 'STUDENT') ? null :
            { _id: userId, role: 'STUDENT', accountStatus: options.inactiveUser ? 'INACTIVE' : 'ACTIVE' });
    });
    t.mock.method(User, 'find', filter => {
        assert.deepEqual(filter, { role: 'COORDINATOR', accountStatus: 'ACTIVE' });
        return query(() => [{ _id: staffId }]);
    });
    t.mock.method(Notification, 'findOneAndUpdate', async (filter, update, settings) => {
        checkOptions(settings); assert.ok([userId, staffId].includes(String(filter.recipientUserId))); assert.equal(filter.channel, 'IN_APP');
        assert.equal(settings.upsert, true); assert.equal(settings.runValidators, true);
        assert.deepEqual(Object.keys(update), ['$setOnInsert']);
        if (settings.session !== session) assert.fail('Notification left transaction');
        if (options.notificationFailure) throw new Error('notification failed');
        const existing = state.notices.find(n => n.dedupeKey === filter.dedupeKey && String(n.recipientUserId) === String(filter.recipientUserId));
        if (existing) return existing;
        state.notices.push({ ...update.$setOnInsert }); return state.notices.at(-1);
    });
    return { session, ownerLookup, recipientLookup, get state() { return state; }, get commits() { return commits; }, get ended() { return ended; } };
}

for (const deferred of [false, true]) for (const studentType of ['NORMAL', 'ADVISING']) {
    test(`${deferred ? 'deferred cancellation' : 'refund'} preserves eligibility and notifies its ${studentType} historical owner`, async t => {
        const f = fixture(t, { deferred, studentType });
        const result = await reverseExtraHoursFinancialRecord(args);
        assert.equal(result.action, deferred ? 'DEFERRED_CHARGE_CANCELLATION' : 'REFUND');
        assert.equal(result.settlementStatus, deferred ? 'CANCELLED' : 'REFUNDED'); assert.equal(result.amount, 10);
        assert.equal(f.state.wallet.balance, deferred ? 30 : 40); assert.equal(f.state.records.length, 1);
        assert.equal(f.state.notices.length, 2);
        const studentNotice = f.state.notices.find(n => String(n.recipientUserId) === userId);
        const coordinatorNotice = f.state.notices.find(n => String(n.recipientUserId) === staffId);
        assert.equal(studentNotice.type, deferred ? 'EXTRA_HOURS_DEFERRED_CHARGE_CANCELLED' : 'EXTRA_HOURS_REFUNDED');
        assert.equal(studentNotice.dedupeKey, `extra-hours-reversal:${recordId}`);
        assert.equal(coordinatorNotice.type, 'EXTRA_HOURS_FINANCIAL_REVERSAL_REQUIRES_ACTION');
        assert.equal(f.commits, 1); assert.equal(f.ended, 1);
        assert.deepEqual(f.ownerLookup.mock.calls[0].arguments[0], { _id: studentId, studentType: { $in: ['NORMAL', 'ADVISING'] } });
    });
    for (const options of [{ missingStudent: true }, { ownerUserId: null }, { ownerUserId: 'invalid' }, { missingUser: true }, { userRole: 'ADVISOR' }, { studentType: 'UNKNOWN' }]) {
        test(`${deferred ? 'deferred cancellation' : 'refund'} rejects invalid owner ${studentType} ${JSON.stringify(options)} and rolls back`, async t => {
            const f = fixture(t, { deferred, studentType, ...options }); const before = structuredClone(f.state);
            await assert.rejects(reverseExtraHoursFinancialRecord(args), { code: 'NOTIFICATION_OWNER_UNAVAILABLE' });
            assert.deepEqual(f.state, before); assert.equal(f.commits, 0); assert.equal(f.ended, 1);
        });
    }
    for (const options of [{ notificationFailure: true }, { commitFailure: true }]) {
        test(`${deferred ? 'deferred cancellation' : 'refund'} ${studentType}: ${JSON.stringify(options)} rolls back financial and notification writes`, async t => {
            const f = fixture(t, { deferred, studentType, ...options }); const before = structuredClone(f.state);
            await assert.rejects(reverseExtraHoursFinancialRecord(args), /failed/);
            assert.deepEqual(f.state, before); assert.equal(f.commits, 0); assert.equal(f.ended, 1);
        });
    }
}

for (const deferred of [false, true]) test(`replay and transaction retry do not duplicate ${deferred ? 'cancellation' : 'refund'} or reset read state`, async t => {
    const f = fixture(t, { deferred, retry: true });
    await reverseExtraHoursFinancialRecord(args);
    assert.equal(f.state.records.length, 1); assert.equal(f.state.notices.length, 2);
    const notice = f.state.notices.find(n => String(n.recipientUserId) === userId); notice.isRead = true; notice.readAt = at;
    await notifyStudentEvent({ studentId, type: notice.type, message: notice.message,
        entityType: notice.relatedEntityType, entityId: notice.relatedEntityId, eventKey: notice.dedupeKey, session: f.session });
    assert.equal(f.state.notices.length, 2); assert.equal(notice.isRead, true); assert.equal(notice.readAt, at);
    const before = structuredClone(f.state);
    await assert.rejects(reverseExtraHoursFinancialRecord(args), { code: 'FINANCIAL_RECORD_ALREADY_REVERSED' });
    assert.deepEqual(f.state, before);
});

for (const type of ['EXTRA_HOURS_PAYMENT_SUCCEEDED', 'EXTRA_HOURS_CHARGE_DEFERRED']) test(`${type} reaches a reclassified owner without changing payment eligibility`, async t => {
    const f = fixture(t); const before = structuredClone(f.state);
    await notifyStudentEvent({ studentId, type, message: 'Recorded financial outcome.', entityType: 'ExtraHoursRequest', entityId: requestId, eventKey: `event:${type}`, session: f.session });
    assert.equal(f.state.notices[0].recipientUserId, userId);
    assert.deepEqual(f.state.wallet, before.wallet); assert.deepEqual(f.state.request, before.request); assert.deepEqual(f.state.records, []);
});

for (const type of ['SLOT_CHANGE_DECIDED', 'EXTRA_HOURS_DECIDED', 'GRADUATION_PLAN_DECIDED', 'EXIT_EXAM_DECIDED', 'UNRECOGNIZED_EVENT']) test(`${type} retains the current Advising Student restriction`, async t => {
    const f = fixture(t);
    await assert.rejects(notifyStudentEvent({ studentId, type, message: 'Advising update.', entityType: 'Request', entityId: requestId, eventKey: type, session: f.session }), { code: 'NOTIFICATION_OWNER_UNAVAILABLE' });
    assert.deepEqual(f.ownerLookup.mock.calls[0].arguments[0], { _id: studentId, studentType: 'ADVISING' });
    assert.equal(f.state.notices.length, 0); assert.equal(f.recipientLookup.mock.callCount(), 0);
});
test('Advisor notifications still ignore a Normal Student rather than redirecting delivery', async t => {
    const f = fixture(t);
    await notifyAssignedAdvisor({ studentId, requestId, action: 'SUBMITTED', session: f.session });
    assert.equal(f.state.notices.length, 0); assert.equal(f.recipientLookup.mock.callCount(), 0);
});
test('an inactive existing student account retains ownership of a historical refund', async t => {
    const f = fixture(t, { inactiveUser: true });
    await reverseExtraHoursFinancialRecord(args); assert.equal(f.state.notices.find(n => String(n.recipientUserId) === userId).recipientUserId, userId);
});
for (const actor of ['normal_student', 'advising_student', 'advisor']) test(`notification fix does not grant ${actor} refund permission`, async t => {
    const f = fixture(t); const before = structuredClone(f.state);
    await assert.rejects(reverseExtraHoursFinancialRecord({ ...args, actor: { actor, id: userId } }), { code: 'FORBIDDEN' });
    assert.deepEqual(f.state, before); assert.equal(f.ownerLookup.mock.callCount(), 0);
});
test('notification fix does not allow reversing a request that is not cancelled', async t => {
    const f = fixture(t, { requestStatus: 'SUBMITTED' }); const before = structuredClone(f.state);
    await assert.rejects(reverseExtraHoursFinancialRecord(args), { code: 'REQUEST_NOT_CANCELLED' });
    assert.deepEqual(f.state, before); assert.equal(f.ownerLookup.mock.callCount(), 0);
});

// Load the exact original service in memory with the same mocked dependencies.
// No checkout, source-file rewrite, database connection or Git history mutation.
const serviceUrl = new URL('../src/services/extraHoursFinancialReversalService.js', import.meta.url);
const baseSource = execFileSync('git', ['show', 'fddf6ba:server/src/services/extraHoursFinancialReversalService.js'], { encoding: 'utf8' })
    .replace(/from (["'])(\.[^"']+)\1/g, (_match, _quote, specifier) => `from '${new URL(specifier, serviceUrl).href}'`)
    .replace('from "mongoose"', `from '${import.meta.resolve('mongoose')}'`);
const { reverseExtraHoursFinancialRecord: baseReverse } = await import(`data:text/javascript;base64,${Buffer.from(baseSource).toString('base64')}`);
for (const studentType of ['NORMAL', 'ADVISING']) for (const deferred of [false, true]) test(`fddf6ba parity: ${studentType} ${deferred ? 'cancellation' : 'refund'} retains the same financial outcome`, async t => {
    async function run(reverse) {
        const f = fixture(t, { studentType, deferred });
        const result = await reverse(args);
        return { result, walletBalance: f.state.wallet.balance, settlementStatus: f.state.request.settlementStatus,
            history: f.state.request.statusHistory, reversal: f.state.records[0], notices: f.state.notices.length };
    }
    const before = await run(baseReverse), after = await run(reverseExtraHoursFinancialRecord);
    // The existing reversal generator creates a new random reference per operation.
    delete before.reversal.transactionReference; delete after.reversal.transactionReference;
    assert.deepEqual(after.result, before.result); assert.equal(after.walletBalance, before.walletBalance);
    assert.equal(after.settlementStatus, before.settlementStatus); assert.deepEqual(after.history, before.history);
    assert.deepEqual(after.reversal, before.reversal); assert.equal(before.notices, 0); assert.equal(after.notices, 2);
});
