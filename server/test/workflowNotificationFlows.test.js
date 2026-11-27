import test from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { Student } from '../src/models/Student.js';
import { User } from '../src/models/User.js';
import { Notification } from '../src/models/Notification.js';
import { SlotChangeRequest } from '../src/models/SlotChangeRequest.js';
import { Schedule } from '../src/models/Schedule.js';
import { AcademicTerm } from '../src/models/AcademicTerm.js';
import { CourseOffering } from '../src/models/CourseOffering.js';
import { Course } from '../src/models/Course.js';
import { ExitExamRequest } from '../src/models/ExitExamRequest.js';
import { GraduationPlan } from '../src/models/graduationPlan.js';
import { MandatoryCourseRemovalRequest } from '../src/models/MandatoryCourseRemovalRequest.js';
import { ExtraHoursRequest } from '../src/models/ExtraHoursRequest.js';
import { ExtraHoursFinancialRecord } from '../src/models/ExtraHoursFinancialRecord.js';
import { ExtraHoursGatewayAttempt } from '../src/models/ExtraHoursGatewayAttempt.js';
import { ExtraHoursPaymentEvidence } from '../src/models/ExtraHoursPaymentEvidence.js';
import { StudentWallet } from '../src/models/StudentWallet.js';
import { InstallmentDeferredCharge } from '../src/models/InstallmentDeferredCharge.js';
import { notifyStudentEvent, notifyAssignedAdvisor } from '../src/services/workflowNotificationService.js';
import { submitSlotChangeRequest, withdrawSlotChangeRequest } from '../src/services/slotChangeRequestService.js';
import { createExitExamRequest, reviewExitExamRequest } from '../src/services/exitExamService.js';
import { reviewSubmittedGraduationPlan } from '../src/services/graduationPlanService.js';
import { submitMandatoryRemoval } from '../src/services/mandatoryCourseRemovalSubmissionService.js';
import { createBachelorProjectExtraHoursRequest } from '../src/services/bachelorProjectExtraHoursService.js';
import { walletPaymentStore } from '../src/services/extraHoursWalletPaymentService.js';
import { deferralStore } from '../src/services/extraHoursDeferralService.js';
import { createExtraHoursHostedPaymentService } from '../src/services/extraHoursHostedPaymentService.js';
import { reverseExtraHoursFinancialRecord } from '../src/services/extraHoursFinancialReversalService.js';

const id = n => String(n).padStart(24, '0');
const studentId = id(1), userId = id(2), advisorId = id(3), coordinatorId = id(4), requestId = id(5), courseId = id(6), termId = id(7), slotId = id(8), offeringId = id(9), planId = id(10);
const at = new Date('2026-11-11T10:00:00Z');

// Database-free transaction fixture. Restoring snapshots demonstrates service
// error propagation and event ordering, not MongoDB's rollback/concurrency.
function fixture(t, options = {}) {
    let state = { notices: [], writes: [], request: { _id: requestId, studentId, courseId, status: 'PENDING' },
        plan: { _id: planId, studentId, status: 'SUBMITTED', submittedAt: at, __v: 0, courseAssignments: [], decisionHistory: [] } };
    const session = {};
    const transaction = async callback => {
        const before = structuredClone(state);
        try { const value = await callback(session); if (options.commitFailure) throw new Error('commit failed'); return value; }
        catch (error) { state = before; throw error; }
    };
    session.withTransaction = callback => transaction(callback);
    session.endSession = async () => {};
    t.mock.method(mongoose, 'startSession', async () => session);
    t.mock.method(mongoose.connection, 'transaction', transaction);
    function query(value) {
        return { select() { return this; }, populate() { return this; }, sort() { return this; }, limit() { return this; },
            session(actual) { assert.ok(actual === session || actual === null); return this; },
            lean: async () => value,
            then: (resolve, reject) => Promise.resolve(value).then(resolve, reject) };
    }
    t.mock.method(Student, 'findOne', filter => {
        assert.equal(filter._id, studentId);
        if (typeof filter.studentType === 'object') assert.deepEqual(filter.studentType, { $in: ['NORMAL', 'ADVISING'] });
        else assert.equal(filter.studentType, 'ADVISING');
        const studentType = options.studentType ?? 'ADVISING';
        const matchesType = typeof filter.studentType === 'string' ? filter.studentType === studentType : filter.studentType.$in.includes(studentType);
        return query(options.missingOwner || !matchesType ? null : { _id: studentId, userId, studentType, assignedAdvisorId: options.unassigned ? null : advisorId,
            courseRecords: [{ courseId, status: 'failed', grade: 'F' }], completedHours: 160 });
    });
    t.mock.method(Student, 'findById', () => query({ _id: studentId, userId, studentType: 'ADVISING', assignedAdvisorId: advisorId,
        courseRecords: [{ courseId, status: 'failed', grade: 'F' }], completedHours: 160 }));
    t.mock.method(Student, 'updateOne', async (_filter, _update, opts) => { assert.equal(opts.session, session); return { matchedCount: 1, modifiedCount: 1 }; });
    t.mock.method(User, 'findOne', filter => {
        if (filter.role === 'STUDENT') {
            assert.deepEqual(filter, { _id: userId, role: 'STUDENT' });
            return query({ _id: userId });
        }
        assert.deepEqual(filter, { _id: advisorId, role: 'ADVISOR', accountStatus: 'ACTIVE', 'advisorMembership.isActive': true });
        return query(options.inactiveAdvisor ? null : { _id: advisorId });
    });
    t.mock.method(User, 'find', filter => {
        assert.deepEqual(filter, { role: 'COORDINATOR', accountStatus: 'ACTIVE' });
        return query(options.coordinators ?? [{ _id: coordinatorId }]);
    });
    t.mock.method(Notification, 'findOneAndUpdate', async (filter, update, opts) => {
        assert.equal(opts.session, session);
        assert.equal(opts.upsert, true);
        assert.equal(filter.channel, 'IN_APP');
        assert.deepEqual(Object.keys(update), ['$setOnInsert']);
        if (options.notificationFailure) throw new Error('notification failed');
        const existing = state.notices.find(n => n.dedupeKey === filter.dedupeKey && String(n.recipientUserId) === String(filter.recipientUserId));
        if (existing) return existing;
        const notice = { ...update.$setOnInsert };
        state.notices.push(notice);
        return notice;
    });
    t.mock.method(Course, 'findById', () => query({ _id: courseId, courseCode: 'CS1' }));
    t.mock.method(Course, 'find', () => query([{ _id: courseId, courseCode: 'CS1', creditHours: 3 }]));
    t.mock.method(AcademicTerm, 'findById', () => query({ advisingDeadline: new Date('2099-01-01') }));
    t.mock.method(AcademicTerm, 'find', () => query([]));
    t.mock.method(Schedule, 'findOneAndUpdate', () => query({ _id: id(20) }));
    t.mock.method(Schedule, 'findOne', () => query(null));
    t.mock.method(CourseOffering, 'findOne', () => query({ slots: [{ _id: slotId, type: 'LAB' }] }));
    t.mock.method(MandatoryCourseRemovalRequest, 'find', () => query([]));
    t.mock.method(MandatoryCourseRemovalRequest, 'findOne', () => query(null));
    t.mock.method(ExitExamRequest, 'findOne', () => query(null));
    t.mock.method(ExitExamRequest, 'findById', () => query(state.request));
    t.mock.method(GraduationPlan, 'findById', () => query(state.plan));
    for (const [Model, entity] of [[SlotChangeRequest, 'slot'], [ExitExamRequest, 'exit'], [MandatoryCourseRemovalRequest, 'removal'], [ExtraHoursRequest, 'extra']]) {
        t.mock.method(Model, 'create', async ([record], opts) => {
            assert.equal(opts.session, session);
            if (options.writeFailure) throw new Error('write failed');
            state.writes.push(entity);
            state.request = { ...record, _id: requestId, status: record.status ?? 'PENDING' };
            return [state.request];
        });
    }
    for (const [Model, entity] of [[SlotChangeRequest, 'slot'], [ExitExamRequest, 'exit'], [GraduationPlan, 'plan']]) {
        t.mock.method(Model, 'updateOne', async (filter, update, opts) => {
            assert.equal(opts.session, session);
            assert.equal(filter.status, entity === 'plan' ? 'SUBMITTED' : 'PENDING');
            if (options.stale) return { modifiedCount: 0 };
            state.writes.push(entity);
            Object.assign(entity === 'plan' ? state.plan : state.request, update.$set);
            return { matchedCount: 1, modifiedCount: 1 };
        });
    }
    t.mock.method(SlotChangeRequest, 'exists', filter => { assert.equal(filter.studentId, studentId); return query(options.notOwned ? null : { _id: requestId }); });
    return { session, query, transaction, get state() { return state; } };
}

const slotInput = { termId, courseOfferingId: offeringId, currentSlotId: slotId };
for (const action of ['SUBMITTED', 'WITHDRAWN']) {
    const run = () => action === 'SUBMITTED' ? submitSlotChangeRequest(studentId, slotInput) : withdrawSlotChangeRequest(studentId, requestId);
    test(`119 ${action}: only the current active assigned Advisor receives the committed event`, async t => {
        const f = fixture(t); await run();
        assert.equal(f.state.notices.length, 1);
        assert.equal(f.state.notices[0].recipientUserId, advisorId);
        assert.equal(f.state.notices[0].type, `SLOT_CHANGE_${action}`);
        assert.equal(f.state.notices[0].relatedEntityId, requestId);
        assert.equal(f.state.writes.length, 1);
    });
    for (const options of [{ notificationFailure: true }, { commitFailure: true }]) test(`119 ${action}: ${JSON.stringify(options)} aborts request and event`, async t => {
        const f = fixture(t, options); await assert.rejects(run(), /failed/);
        assert.equal(f.state.writes.length, 0); assert.equal(f.state.notices.length, 0);
    });
}
test('119 absent/inactive Advisors and unassigned students never redirect delivery', async t => {
    for (const options of [{ inactiveAdvisor: true }, { unassigned: true }]) await t.test(JSON.stringify(options), async t => {
        const f = fixture(t, options); await submitSlotChangeRequest(studentId, slotInput); assert.equal(f.state.notices.length, 0);
    });
});
test('119 replay preserves read state and submission/withdrawal are distinct events', async t => {
    const f = fixture(t);
    const args = { studentId, requestId, action: 'SUBMITTED', session: f.session };
    const n = await notifyAssignedAdvisor(args); n.isRead = true; n.readAt = at;
    assert.equal(await notifyAssignedAdvisor(args), n);
    await notifyAssignedAdvisor({ ...args, action: 'WITHDRAWN' });
    assert.equal(f.state.notices.length, 2); assert.equal(n.isRead, true); assert.equal(n.readAt, at);
});
for (const notOwned of [false, true]) test(`119 failed pending/ownership withdrawal emits nothing (${notOwned})`, async t => {
    const f = fixture(t, { stale: true, notOwned });
    await assert.rejects(withdrawSlotChangeRequest(studentId, requestId), { status: notOwned ? 404 : 409 });
    assert.equal(f.state.notices.length, 0);
});

const requestFlows = {
    exit: () => createExitExamRequest({ studentId, advisorUserId: advisorId, courseId, reason: 'Cannot repeat before graduation.' }),
    removal: () => submitMandatoryRemoval({ studentId, termId, courseId, reasonCode: 'OVER_157_HOURS', reason: 'Defer until later.', actor: 'advisor', userId: advisorId }),
    extra: f => createBachelorProjectExtraHoursRequest({ studentId, termId, requestedByUserId: advisorId, prepared: { requestedHours: 1 }, session: f.session }),
};
for (const [kind, run] of Object.entries(requestFlows)) {
    test(`120 ${kind} submission: only the active Coordinator receives a linked action event`, async t => {
        const f = fixture(t); await f.transaction(() => run(f));
        assert.equal(f.state.notices.length, 1); assert.equal(f.state.notices[0].recipientUserId, coordinatorId);
        assert.equal(f.state.notices[0].relatedEntityId, requestId); assert.equal(f.state.writes.length, 1);
    });
    for (const options of [{ notificationFailure: true }, { writeFailure: true }, { coordinators: [] }, { coordinators: [{ _id: coordinatorId }, { _id: id(50) }] }, { commitFailure: true }]) {
        test(`120 ${kind}: ${JSON.stringify(options)} retains no request/event`, async t => {
            const f = fixture(t, options); await assert.rejects(f.transaction(() => run(f)));
            assert.equal(f.state.writes.length, 0); assert.equal(f.state.notices.length, 0);
        });
    }
}
for (const kind of ['exit', 'plan']) for (const decision of (kind === 'exit' ? ['APPROVED', 'REJECTED'] : ['ACCEPTED', 'REJECTED'])) {
    const run = () => kind === 'exit' ? reviewExitExamRequest({ requestId, coordinatorUserId: coordinatorId, decision, responseNote: 'Reviewed.' })
        : reviewSubmittedGraduationPlan({ planId, coordinatorUserId: coordinatorId, decision, responseNote: 'Reviewed.' });
    test(`117 ${kind} ${decision}: notifies only the student after the guarded decision`, async t => {
        const f = fixture(t); await run();
        assert.equal(f.state.notices.length, 1); assert.equal(f.state.notices[0].recipientUserId, userId);
        assert.match(f.state.notices[0].message, new RegExp(decision.toLowerCase()));
        assert.doesNotMatch(f.state.notices[0].message, /Reviewed|private|CS1/);
        await assert.rejects(run()); assert.equal(f.state.notices.length, 1);
    });
    for (const options of [{ notificationFailure: true }, { stale: true }, { commitFailure: true }]) test(`117 ${kind} ${decision}: ${JSON.stringify(options)} does not retain a decision/event`, async t => {
        const f = fixture(t, options); await assert.rejects(run());
        assert.equal(f.state.writes.length, 0); assert.equal(f.state.notices.length, 0);
    });
}
test('117 missing/incorrect student type fails closed instead of sending to staff or another student', async t => {
    const f = fixture(t, { missingOwner: true });
    await assert.rejects(notifyStudentEvent({ studentId, type: 'EVENT', message: 'Event', entityId: requestId, eventKey: 'event', session: f.session }), { code: 'NOTIFICATION_OWNER_UNAVAILABLE' });
    assert.equal(f.state.notices.length, 0);
});

// Exercise real payment adapters: ledger/evidence must precede notification;
// there is no real payment, database record or external transport in this suite.
for (const [kind, studentType] of [['wallet', 'ADVISING'], ['deferred', 'ADVISING'], ['wallet', 'NORMAL'], ['deferred', 'NORMAL']]) for (const failure of [null, 'ledger', 'evidence', 'notification']) {
    test(`117 ${kind} ${studentType} adapter event ordering and ${failure ?? 'success'}`, async t => {
        const f = fixture(t, { studentType, notificationFailure: failure === 'notification' });
        const calls = [];
        const record = { studentId, extraHoursRequestId: requestId, amount: 10, transactionReference: 'fictional', occurredAt: at };
        const records = { async create(_rows, opts) { assert.equal(opts.session, f.session); calls.push('ledger'); if (failure === 'ledger') throw new Error('ledger failed'); return [{ _id: id(30) }]; } };
        const evidence = { async create(_rows, opts) { assert.equal(opts.session, f.session); calls.push('evidence'); if (failure === 'evidence') throw new Error('evidence failed'); } };
        const store = kind === 'wallet' ? walletPaymentStore(f.session, { records, evidence }) : deferralStore(f.session, { records });
        const run = () => store.record(record, { _id: requestId, academicTermId: termId });
        if (failure && !(kind === 'deferred' && failure === 'evidence')) await assert.rejects(run(), /failed/);
        else { await run(); assert.equal(f.state.notices[0].recipientUserId, userId); }
        assert.deepEqual(calls, kind === 'wallet' && failure !== 'ledger' ? ['ledger', 'evidence'] : ['ledger']);
        assert.equal(f.state.notices.length, failure && !(kind === 'deferred' && failure === 'evidence') ? 0 : 1);
    });
}

for (const [status, failure, studentType = 'ADVISING'] of [...['SUCCEEDED', 'FAILED', 'CANCELLED', 'EXPIRED', 'PENDING', 'UNKNOWN'].map(status => [status, null]), ...['claim', 'ledger', 'evidence', 'notification'].map(failure => ['SUCCEEDED', failure]), ['SUCCEEDED', null, 'NORMAL']]) test(`117 gateway ${status}, ${studentType}, failure=${failure}: only committed success notifies`, async t => {
    const f = fixture(t, { studentType, notificationFailure: failure === 'notification' });
    const attempt = { _id: id(31), studentId, requestId, academicTermId: termId, initiatedBy: userId, recordId: id(32),
        providerOrderId: 'fictional-order', merchantId: 'fictional-merchant', amountPiasters: 1000, currency: 'EGP', status: 'PENDING', expiresAt: new Date('2099-01-01') };
    const request = { _id: requestId, studentId, academicTermId: termId, requestStatus: 'SUBMITTED', coordinatorDecision: 'APPROVED',
        paymentChoice: 'PAY_NOW', paymentChoiceConfirmedAt: at, approvedTotalCost: 10, settlementStatus: 'PAYMENT_PENDING', settlementOption: 'PAYMENT_GATEWAY' };
    t.mock.method(ExtraHoursGatewayAttempt, 'findById', () => f.query(attempt));
    t.mock.method(ExtraHoursGatewayAttempt, 'updateOne', async (_filter, update) => { Object.assign(attempt, update.$set); return { modifiedCount: 1 }; });
    t.mock.method(ExtraHoursRequest, 'findOne', () => f.query(request));
    t.mock.method(ExtraHoursRequest, 'updateOne', async () => ({ modifiedCount: failure === 'claim' ? 0 : 1 }));
    t.mock.method(ExtraHoursFinancialRecord, 'findOne', () => f.query({ _id: id(32) }));
    t.mock.method(ExtraHoursFinancialRecord, 'countDocuments', () => f.query(0));
    t.mock.method(ExtraHoursFinancialRecord, 'updateOne', async () => ({ modifiedCount: failure === 'ledger' ? 0 : 1 }));
    t.mock.method(ExtraHoursPaymentEvidence, 'create', async () => { if (failure === 'evidence') throw new Error('evidence failed'); return []; });
    const proof = { status, specialReference: `gwc-${attempt._id}`, providerOrderId: attempt.providerOrderId, merchantId: attempt.merchantId, transactionReference: 'fictional-reference', currency: 'EGP', amountPiasters: 1000 };
    const provider = { sandbox: true, merchantId: attempt.merchantId, create() {}, isCheckoutUrl() { return false; }, inquireOrder: async () => proof, webhook: async () => proof };
    const service = createExtraHoursHostedPaymentService({ provider, runTransaction: f.transaction, now: () => at });
    if (failure) { await assert.rejects(service.webhook({})); assert.equal(f.state.notices.length, 0); return; }
    await service.webhook({});
    assert.equal(f.state.notices.length, status === 'SUCCEEDED' ? 1 : 0);
    if (status === 'SUCCEEDED') { await service.webhook({}); assert.equal(f.state.notices.length, 1); assert.equal(f.state.notices[0].recipientUserId, userId); }
});

for (const kind of ['PAYMENT_ATTEMPT', 'DEFERRED_CHARGE']) for (const failure of [false, true]) test(`117 ${kind} reversal notifies its owner atomically; failure=${failure}`, async t => {
    const f = fixture(t, { notificationFailure: failure });
    const original = { _id: id(40), studentId, extraHoursRequestId: requestId, status: 'SUCCEEDED', recordType: kind,
        amount: 10, settlementOption: kind === 'PAYMENT_ATTEMPT' ? 'WALLET' : 'NEXT_UNIVERSITY_INSTALLMENT', deferredChargeReference: id(41) };
    const request = { _id: requestId, studentId, academicTermId: termId, requestStatus: 'CANCELLED', settlementStatus: kind === 'PAYMENT_ATTEMPT' ? 'PAID' : 'DEFERRED_TO_NEXT_INSTALLMENT' };
    t.mock.method(ExtraHoursFinancialRecord, 'findById', () => f.query(original));
    t.mock.method(ExtraHoursFinancialRecord, 'findOne', () => f.query(null));
    t.mock.method(ExtraHoursFinancialRecord, 'create', async ([record]) => { f.state.writes.push('reversal'); return [{ ...record, _id: id(42) }]; });
    t.mock.method(ExtraHoursRequest, 'findOne', () => f.query(request));
    t.mock.method(ExtraHoursRequest, 'updateOne', async () => ({ modifiedCount: 1 }));
    t.mock.method(StudentWallet, 'findOne', () => f.query(null));
    t.mock.method(StudentWallet, 'create', async ([record]) => [{ ...record, _id: id(43) }]);
    t.mock.method(InstallmentDeferredCharge, 'findOne', () => f.query({ _id: id(41) }));
    t.mock.method(InstallmentDeferredCharge, 'updateOne', async () => ({ modifiedCount: 1 }));
    const run = () => reverseExtraHoursFinancialRecord({ actor: { actor: 'coordinator', id: coordinatorId }, recordId: original._id, reason: 'Eligible cancelled request.', now: () => at });
    if (failure) { await assert.rejects(run(), /notification failed/); assert.equal(f.state.writes.length, 0); assert.equal(f.state.notices.length, 0); }
    else {
        await run();
        assert.equal(f.state.notices.length, 2);
        const studentNotice = f.state.notices.find(n => String(n.recipientUserId) === userId);
        const coordinatorNotice = f.state.notices.find(n => String(n.recipientUserId) === coordinatorId);
        assert.equal(studentNotice.type, kind === 'PAYMENT_ATTEMPT' ? 'EXTRA_HOURS_REFUNDED' : 'EXTRA_HOURS_DEFERRED_CHARGE_CANCELLED');
        assert.equal(coordinatorNotice.type, 'EXTRA_HOURS_FINANCIAL_REVERSAL_REQUIRES_ACTION');
    }
});
