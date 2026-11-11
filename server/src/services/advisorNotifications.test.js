import test from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { Student } from '../models/Student.js';
import { User } from '../models/User.js';
import { Notification } from '../models/Notification.js';
import { assignAdvisorToStudent } from './advisingStudentService.js';
import { createInAppNotification, markInAppNotificationRead } from './studentFeatureService.js';
import { assignAdvisorSchema } from '../validation/advisingStudentSchema.js';
import { assignAdvisor } from '../controllers/advisingStudentController.js';

function fixture(t, options = {}) {
    const student = {
        _id: 'student', studentNumber: 'TEST-1',
        assignedAdvisorId: options.assigned ? new mongoose.Types.ObjectId() : null,
    };
    const advisor = { _id: new mongoose.Types.ObjectId(), fullName: 'Advisor' };
    if (options.sameAdvisor) student.assignedAdvisorId = advisor._id;
    const studentUser = { _id: 'student-user', fullName: 'Test Student' };
    let assigned = Boolean(options.assigned);
    let queries = 0;
    t.mock.method(User, 'findOne', filter => ({ select: async () => {
        queries++;
        if (filter.role === 'STUDENT') {
            assert.equal(filter.normalizedEmail, 'student@example.test');
            return options.missingUser ? null : studentUser;
        }
        assert.equal(filter.role, 'ADVISOR');
        assert.equal(filter.accountStatus, 'ACTIVE');
        assert.equal(filter['advisorMembership.isActive'], true);
        assert.equal(filter.normalizedEmail, 'advisor@example.test');
        return options.unavailableAdvisor ? null : advisor;
    } }));
    t.mock.method(Student, 'findOne', async filter => {
        assert.deepEqual(filter, { userId: 'student-user', studentType: 'ADVISING' });
        return options.notAdvising ? null : { ...student, assignedAdvisorId: assigned ? (student.assignedAdvisorId ?? advisor._id) : null };
    });
    const session = {
        withTransaction: async callback => {
            await callback();
            if (options.retry) await callback();
            if (options.commitFailure) throw new Error('commit failed');
        },
        endSession: t.mock.fn(async () => {}),
    };
    t.mock.method(mongoose, 'startSession', async () => session);
    const close = t.mock.method(Student, 'updateOne', async (filter, update, settings) => {
        assert.equal(settings.session, session);
        assert.equal(filter._id, 'student');
        assert.ok(update.$set['advisorHistory.$[current].unassignedAt'] instanceof Date);
        return { matchedCount: options.closeConflict ? 0 : 1 };
    });
    const update = t.mock.method(Student, 'findOneAndUpdate', async (filter, updates, settings) => {
        assert.equal(filter._id, 'student');
        assert.equal(settings.session, session);
        assert.equal(settings.runValidators, true);
        assert.equal(updates.$set.assignedAdvisorId, advisor._id);
        if (options.updateFailure) throw new Error('assignment write failed');
        if (options.conflict) return null;
        assigned = true;
        return { populate: async () => {} };
    });
    const notifications = t.mock.method(Notification, 'findOneAndUpdate', async (filter, updates, settings) => {
        assert.ok(update.mock.callCount() > 0);
        assert.equal(filter.recipientUserId, advisor._id);
        assert.notEqual(filter.recipientUserId, studentUser._id);
        assert.notEqual(filter.recipientUserId, student.assignedAdvisorId);
        assert.match(filter.dedupeKey, /^advisor-assignment:[a-f0-9]{24}$/);
        assert.equal(settings.session, session);
        assert.equal(settings.upsert, true);
        assert.deepEqual(Object.keys(updates), ['$setOnInsert']);
        const data = updates.$setOnInsert;
        assert.equal(data.type, 'ADVISING_STUDENT_ASSIGNED');
        assert.equal(data.relatedEntityType, 'Student');
        assert.equal(data.relatedEntityId, 'student');
        assert.match(data.message, /Test Student \(TEST-1\)/);
        assert.equal(data.channel, 'IN_APP');
        assert.equal(data.deliveryStatus, 'sent');
        assert.equal(data.isRead, false);
        if (options.notificationFailure) throw new Error('notification write failed');
        return data;
    });
    return { session, notifications, update, close, advisor, queries: () => queries };
}

const assign = action => assignAdvisorToStudent(' Student@Example.Test ', ' Advisor@Example.Test ', action);

for (const action of ['assign', 'reassign']) {
    test(`${action} notifies only the new active advisor in the successful assignment transaction`, async t => {
        const f = fixture(t, { assigned: action === 'reassign' });
        const result = await assign(action);
        assert.equal(result.advisor, f.advisor);
        assert.equal(f.notifications.mock.callCount(), 1);
        assert.equal(f.close.mock.callCount(), action === 'reassign' ? 1 : 0);
        assert.equal(f.session.endSession.mock.callCount(), 1);
    });
}

for (const [options, error] of [
    [{ missingUser: true }, 'STUDENT_NOT_FOUND'],
    [{ notAdvising: true }, 'NOT_ADVISING_STUDENT'],
    [{ unavailableAdvisor: true }, 'ADVISOR_NOT_AVAILABLE'],
    [{ assigned: true }, 'STUDENT_ALREADY_HAS_ADVISOR'],
    [{ assigned: true, sameAdvisor: true }, 'ADVISOR_ALREADY_ASSIGNED'],
]) {
    test(`failed eligibility check ${error} creates no notification`, async t => {
        const f = fixture(t, options);
        const result = await assign(options.sameAdvisor ? 'reassign' : 'assign');
        assert.equal(result.error, error);
        assert.equal(f.update.mock.callCount(), 0);
        assert.equal(f.notifications.mock.callCount(), 0);
    });
}

test('reassign without an existing advisor creates no notification', async t => {
    const f = fixture(t);
    assert.equal((await assign('reassign')).error, 'STUDENT_HAS_NO_ADVISOR');
    assert.equal(f.notifications.mock.callCount(), 0);
});

for (const [options, error] of [
    [{ conflict: true }, 'ADVISOR_ASSIGNMENT_CONFLICT'],
    [{ updateFailure: true }, 'assignment write failed'],
    [{ assigned: true, closeConflict: true }, 'ADVISOR_ASSIGNMENT_CONFLICT'],
]) {
    test(`assignment write failure ${JSON.stringify(options)} creates no notification`, async t => {
        const f = fixture(t, options);
        await assert.rejects(assign(options.assigned ? 'reassign' : 'assign'), { message: error });
        assert.equal(f.notifications.mock.callCount(), 0);
        assert.equal(f.session.endSession.mock.callCount(), 1);
    });
}

for (const options of [{ notificationFailure: true }, { commitFailure: true }]) {
    test(`transaction failure ${JSON.stringify(options)} is propagated without reporting success`, async t => {
        const f = fixture(t, options);
        await assert.rejects(assign('assign'), /(?:notification write|commit) failed/);
        assert.equal(f.notifications.mock.callCount(), 1);
        assert.equal(f.session.endSession.mock.callCount(), 1);
    });
}

test('repeating a successful assignment or same-advisor reassignment sends nothing extra', async t => {
    const f = fixture(t);
    await assign('assign');
    assert.equal((await assign('assign')).error, 'STUDENT_ALREADY_HAS_ADVISOR');
    assert.equal((await assign('reassign')).error, 'ADVISOR_ALREADY_ASSIGNED');
    assert.equal(f.notifications.mock.callCount(), 1);
});

test('transaction callback retries retain the same notification event key', async t => {
    const f = fixture(t, { retry: true });
    await assign('assign');
    assert.equal(f.notifications.mock.callCount(), 2);
    const keys = f.notifications.mock.calls.map(call => call.arguments[0].dedupeKey);
    assert.equal(keys[0], keys[1]);
});

test('different successful assignment events receive different keys', async t => {
    const f = fixture(t, { assigned: true });
    await assign('reassign');
    await assign('reassign');
    const keys = f.notifications.mock.calls.map(call => call.arguments[0].dedupeKey);
    assert.notEqual(keys[0], keys[1]);
});

test('notification retries use insert-only upserts without resetting read state', async t => {
    const saved = { isRead: true, readAt: new Date() };
    t.mock.method(Notification, 'findOneAndUpdate', async (filter, update, settings) => {
        assert.deepEqual(filter, { recipientUserId: 'advisor', channel: 'IN_APP', dedupeKey: 'event' });
        assert.deepEqual(Object.keys(update), ['$setOnInsert']);
        assert.equal(settings.runValidators, true);
        assert.equal(settings.upsert, true);
        return saved;
    });
    const input = { recipientUserId: 'advisor', type: 'EVENT', message: 'Assigned', dedupeKey: 'event' };
    assert.equal(await createInAppNotification(input), saved);
    assert.equal(saved.isRead, true);
    await assert.rejects(createInAppNotification({ ...input, dedupeKey: null }), { code: 'INVALID_NOTIFICATION' });
});

test('the dedupe index is unique per recipient/channel and permits null event keys', () => {
    const [fields, options] = Notification.schema.indexes().find(([fields]) => fields.dedupeKey);
    assert.deepEqual(fields, { recipientUserId: 1, channel: 1, dedupeKey: 1 });
    assert.equal(options.unique, true);
    assert.deepEqual(options.partialFilterExpression, { dedupeKey: { $type: 'string' } });
});

test('another advisor cannot mark a private notification read', async t => {
    t.mock.method(Notification, 'findOneAndUpdate', filter => {
        assert.equal(filter.recipientUserId, 'other-advisor');
        assert.equal(filter.channel, 'IN_APP');
        return { lean: async () => null };
    });
    t.mock.method(Notification, 'findOne', filter => {
        assert.equal(filter.recipientUserId, 'other-advisor');
        return { lean: async () => null };
    });
    await assert.rejects(markInAppNotificationRead({ userId: 'other-advisor', notificationId: 'private' }), { status: 404 });
});

test('assignment validation rejects a supplied notification recipient', () => {
    assert.equal(assignAdvisorSchema.safeParse({ params: {}, query: {}, body: {
        studentGucEmail: 'student@example.test', advisorGucEmail: 'advisor@example.test', action: 'assign', recipientUserId: 'other',
    } }).success, false);
});

test('controller forwards notification failures through existing error handling', async t => {
    fixture(t, { notificationFailure: true });
    const errors = [];
    await assignAdvisor({ validated: { body: {
        studentGucEmail: 'student@example.test', advisorGucEmail: 'advisor@example.test', action: 'assign',
    } } }, { status() { assert.fail('Success should not be returned'); } }, error => errors.push(error));
    assert.equal(errors[0].message, 'notification write failed');
});
