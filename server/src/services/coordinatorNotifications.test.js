import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import mongoose from 'mongoose';
import { User } from '../models/User.js';
import { Student } from '../models/Student.js';
import { Course } from '../models/Course.js';
import { AcademicTerm } from '../models/AcademicTerm.js';
import { ExitExamRequest } from '../models/ExitExamRequest.js';
import { GraduationPlan } from '../models/graduationPlan.js';
import { Notification } from '../models/Notification.js';
import { saveGraduationPlan } from './graduationPlanService.js';
import { notifyGraduationPlanSubmitted } from './coordinatorNotificationService.js';
import { markInAppNotificationRead } from './studentFeatureService.js';
import { graduationPlanRouter } from '../routes/graduationPlanRoutes.js';

const advisorId = '100000000000000000000001';
const studentId = '200000000000000000000001';
const coordinatorId = '300000000000000000000001';
const planId = '400000000000000000000001';
const courseId = '500000000000000000000001';
const termId = '600000000000000000000001';
const assignments = [{ courseId, targetAcademicTermId: termId }];

function fixture(t, options = {}) {
    let plan = options.existing ? { _id: planId, studentId, createdByAdvisorId: options.otherAdvisor ? 'other' : advisorId, status: options.status ?? 'DRAFT', __v: 0 } : null;
    let notifications = new Map();
    let ended = 0, committed = 0, writes = 0, deliveries = 0, resolutions = 0, locks = 0;
    const keys = [];
    const session = {
        async withTransaction(callback) {
            const before = structuredClone(plan), noticesBefore = structuredClone(notifications);
            try {
                if (options.retry) {
                    await callback();
                    // Simulated aborted attempt: restore state before a driver callback retry.
                    plan = structuredClone(before); notifications = structuredClone(noticesBefore);
                }
                await callback();
                if (options.commitFailure) throw new Error('commit failed');
                committed++;
            } catch (error) {
                plan = before; notifications = noticesBefore;
                throw error;
            }
        },
        async endSession() { ended++; },
    };
    function query(value) {
        const q = {
            select() { return this; }, populate() { return this; },
            limit(n) { assert.equal(n, 2); return this; },
            session(s) { assert.ok(s === null || s === session); return this; },
            lean: async () => typeof value === 'function' ? value() : value,
            then: (resolve, reject) => Promise.resolve(typeof value === 'function' ? value() : value).then(resolve, reject),
        };
        return q;
    }
    t.mock.method(mongoose, 'startSession', async () => session);
    t.mock.method(Student, 'findOne', () => query(options.noStudent ? null : { _id: studentId, studentType: 'ADVISING', faculty: 'MET', major: 'CS', currentSemester: 7, courseRecords: [] }));
    t.mock.method(Student, 'updateOne', async (filter, update, opts) => { assert.deepEqual(filter, { _id: studentId }); assert.equal(opts.session, session); assert.deepEqual(update, { $inc: { __v: 1 } }); locks++; return { matchedCount: options.lockFailure ? 0 : 1 }; });
    t.mock.method(Course, 'find', () => query([{ _id: courseId, courseCode: 'CS701', courseType: 'CORE', creditHours: 3, curriculumPlacements: [{ faculty: 'MET', major: 'CS', recommendedSemester: 7 }], offeringSeasons: ['WINTER'], prerequisites: [] }]));
    t.mock.method(AcademicTerm, 'find', () => query([{ _id: termId, academicYear: '2026/2027', season: 'WINTER' }]));
    t.mock.method(ExitExamRequest, 'find', () => query([]));
    t.mock.method(GraduationPlan, 'findOne', () => query(() => plan));
    t.mock.method(GraduationPlan, 'findById', () => query(() => plan));
    t.mock.method(GraduationPlan, 'create', async (docs, opts) => {
        writes++;
        if (options.writeFailure) throw new Error('plan write failed');
        if (Array.isArray(docs)) { assert.equal(opts.session, session); plan = { ...docs[0], _id: planId }; return [plan]; }
        plan = { ...docs, _id: planId }; return plan;
    });
    t.mock.method(GraduationPlan, 'findOneAndUpdate', async (filter, update, opts) => {
        assert.equal(opts.session, session);
        assert.deepEqual(filter, { _id: planId, status: 'DRAFT', createdByAdvisorId: advisorId, __v: 0 });
        if (options.stale) return null;
        writes++;
        if (options.writeFailure) throw new Error('plan write failed');
        plan = { ...plan, ...update.$set, __v: 1 }; return plan;
    });
    t.mock.method(User, 'find', (filter) => {
        assert.deepEqual(filter, { role: 'COORDINATOR', accountStatus: 'ACTIVE' });
        resolutions++;
        if (options.lookupFailure) throw new Error('lookup failed');
        return query(options.coordinators ?? [{ _id: coordinatorId }]);
    });
    t.mock.method(Notification, 'findOneAndUpdate', async (filter, update, opts) => {
        assert.equal(opts.session, session);
        assert.equal(opts.upsert, true); assert.equal(opts.runValidators, true);
        assert.equal(filter.recipientUserId, coordinatorId);
        assert.equal(filter.channel, 'IN_APP');
        assert.deepEqual(Object.keys(update), ['$setOnInsert']);
        deliveries++; keys.push(filter.dedupeKey);
        if (options.notificationFailure) throw new Error('notification write failed');
        if (!notifications.has(filter.dedupeKey)) notifications.set(filter.dedupeKey, { ...update.$setOnInsert });
        return notifications.get(filter.dedupeKey);
    });
    return { session, keys, get plan() { return plan; }, get notices() { return notifications; }, get ended() { return ended; }, get committed() { return committed; }, get writes() { return writes; }, get deliveries() { return deliveries; }, get resolutions() { return resolutions; }, get locks() { return locks; } };
}
const submit = (overrides = {}) => saveGraduationPlan({ studentId, advisorUserId: advisorId, courseAssignments: assignments, isDraft: false, ...overrides });

for (const existing of [false, true]) {
    test(`final submission (${existing ? 'existing draft' : 'new plan'}) notifies only the active Coordinator`, async t => {
        const f = fixture(t, { existing });
        const result = await submit();
        assert.equal(result.plan.status, 'SUBMITTED');
        assert.equal(result.plan.coordinatorDecision, 'PENDING');
        assert.equal(f.notices.size, 1); assert.equal(f.locks, 1);
        const [notice] = f.notices.values();
        assert.equal(notice.type, 'GRADUATION_PLAN_SUBMITTED');
        assert.equal(notice.relatedEntityId, planId);
        assert.notEqual(notice.recipientUserId, advisorId);
        assert.notEqual(notice.recipientUserId, studentId);
        assert.equal(f.committed, 1); assert.equal(f.ended, 1);
        await assert.rejects(submit(), { code: 'SUBMITTED_PLAN_CANNOT_BE_MODIFIED' });
        assert.equal(f.deliveries, 1);
    });
}

for (const [coordinators, code] of [[[], 'COORDINATOR_UNAVAILABLE'], [[{ _id: coordinatorId }, { _id: 'another' }], 'COORDINATOR_AMBIGUOUS']]) {
    test(`${code} aborts submission without retaining a plan or notification`, async t => {
        const f = fixture(t, { coordinators });
        await assert.rejects(submit(), { status: 503, code });
        assert.equal(f.plan, null); assert.equal(f.notices.size, 0);
        assert.equal(f.deliveries, 0); assert.equal(f.committed, 0); assert.equal(f.ended, 1);
    });
}

for (const options of [{ notificationFailure: true }, { lookupFailure: true }, { commitFailure: true }, { writeFailure: true }]) {
    test(`submission failure preserves the original draft: ${JSON.stringify(options)}`, async t => {
        const f = fixture(t, { existing: true, ...options });
        await assert.rejects(submit());
        assert.equal(f.plan.status, 'DRAFT'); assert.equal(f.notices.size, 0);
        assert.equal(f.committed, 0); assert.equal(f.ended, 1);
        if (options.writeFailure) assert.equal(f.deliveries, 0);
    });
}

test('invalid final plan produces no writes or notification', async t => {
    const f = fixture(t);
    assert.equal((await submit({ courseAssignments: [] })).failed, true);
    assert.equal(f.writes, 0); assert.equal(f.deliveries, 0); assert.equal(f.resolutions, 0); assert.equal(f.locks, 0);
});

test('saving a private draft does not resolve or notify a Coordinator', async t => {
    const f = fixture(t);
    const result = await submit({ isDraft: true });
    assert.equal(result.plan.status, 'DRAFT');
    assert.equal(f.resolutions, 0); assert.equal(f.deliveries, 0); assert.equal(f.ended, 0);
});

test('another advisor cannot submit the creating advisor\'s draft', async t => {
    const f = fixture(t, { existing: true, otherAdvisor: true });
    await assert.rejects(submit(), { status: 403, code: 'FORBIDDEN' });
    assert.equal(f.writes, 0); assert.equal(f.deliveries, 0);
});

test('stale conditional draft transition emits no event', async t => {
    const f = fixture(t, { existing: true, stale: true });
    await assert.rejects(submit(), { status: 409, code: 'GRADUATION_PLAN_CHANGED' });
    assert.equal(f.plan.status, 'DRAFT'); assert.equal(f.deliveries, 0);
});

for (const [options, code] of [[{ noStudent: true }, 'STUDENT_NOT_FOUND'], [{ lockFailure: true }, 'GRADUATION_PLAN_CHANGED']]) {
    test(`failed student validation/serialization emits nothing: ${code}`, async t => {
        const f = fixture(t, options);
        await assert.rejects(submit(), { code });
        assert.equal(f.writes, 0); assert.equal(f.deliveries, 0);
        assert.equal(f.committed, 0); assert.equal(f.ended, 1);
    });
}

test('driver callback retry preserves event identity and one committed notification', async t => {
    const f = fixture(t, { existing: true, retry: true });
    await submit();
    assert.equal(f.keys.length, 2); assert.equal(f.keys[0], f.keys[1]);
    assert.equal(f.notices.size, 1);
});

test('replaying delivery preserves read state; a later submission has a distinct identity', async t => {
    const f = fixture(t);
    const input = { planId, submissionEventId: 'event-1', session: f.session };
    const first = await notifyGraduationPlanSubmitted(input);
    first.isRead = true; first.readAt = new Date();
    const repeated = await notifyGraduationPlanSubmitted(input);
    assert.equal(repeated.isRead, true); assert.equal(repeated.readAt, first.readAt);
    await notifyGraduationPlanSubmitted({ ...input, submissionEventId: 'event-2' });
    assert.equal(f.notices.size, 2);
});

test('notification helper requires a transaction and event identity', async () => {
    await assert.rejects(notifyGraduationPlanSubmitted({ planId }), /require a transaction/);
});

test('notification index enforces recipient/channel/event uniqueness', () => {
    const index = Notification.schema.indexes().find(([fields]) => fields.dedupeKey);
    assert.deepEqual(index, [{ recipientUserId: 1, channel: 1, dedupeKey: 1 }, { unique: true, partialFilterExpression: { dedupeKey: { $type: 'string' } } }]);
});

test('notification read operations cannot mark another recipient\'s notification', async t => {
    t.mock.method(Notification, 'findOneAndUpdate', filter => {
        assert.equal(filter.recipientUserId, advisorId); assert.equal(filter.channel, 'IN_APP');
        return { lean: async () => null };
    });
    t.mock.method(Notification, 'findOne', filter => {
        assert.equal(filter.recipientUserId, advisorId); return { lean: async () => null };
    });
    await assert.rejects(markInAppNotificationRead({ userId: advisorId, notificationId: planId }), { code: 'NOTIFICATION_NOT_FOUND' });
});

for (const role of [null, 'COORDINATOR', 'ADMINISTRATOR', 'STUDENT', 'INACTIVE_ADVISOR', 'ADVISOR']) {
    test(`graduation submission HTTP authorization: ${role}`, async t => {
        const f = fixture(t);
        t.mock.method(User, 'findById', () => ({ select() { return this; }, lean: async () => ({ _id: advisorId, role: role === 'INACTIVE_ADVISOR' ? 'ADVISOR' : role, accountStatus: role === 'INACTIVE_ADVISOR' ? 'INACTIVE' : 'ACTIVE', advisorMembership: { isActive: true } }) }));
        const app = express(); app.use(express.json());
        app.use((req, _res, next) => { req.session = role ? { userId: advisorId } : {}; next(); });
        app.use('/students/:studentId/graduation-plan', graduationPlanRouter);
        app.use((error, _req, res, _next) => res.status(error.status ?? 500).json({ error: { code: error.code } }));
        const server = app.listen(0, '127.0.0.1');
        try {
            if (!server.listening) await new Promise(resolve => server.once('listening', resolve));
            const response = await fetch(`http://127.0.0.1:${server.address().port}/students/${studentId}/graduation-plan`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ isDraft: false, courseAssignments: assignments, recipientUserId: advisorId }) });
            assert.equal(response.status, role === 'ADVISOR' ? 200 : (!role || role === 'INACTIVE_ADVISOR' ? 401 : 403));
            assert.equal(f.deliveries, role === 'ADVISOR' ? 1 : 0);
        } finally { await new Promise(resolve => server.close(resolve)); }
    });
}
