import test from 'node:test';
import assert from 'node:assert/strict';
import { Notification } from '../models/Notification.js';
import mongoose from 'mongoose';
import { Student } from '../models/Student.js';
import { Schedule } from '../models/Schedule.js';
import { StandardScheduleTemplate } from '../models/StandardScheduleTemplate.js';
import { assignStandardSchedule } from './studentScheduleService.js';
import { isAuthenticated } from '../middleware/isAuthenticated.js';
import { notificationListSchema, notificationReadSchema } from '../validation/notificationSchemas.js';
import {
    createStudentInAppNotification,
    listInAppNotifications,
    markInAppNotificationRead,
} from './studentFeatureService.js';

test('notification list is scoped to the signed-in user and paginated', async (t) => {
    const notification = {
        _id: '111111111111111111111111',
        type: 'SCHEDULE_UPDATED',
        message: 'Your schedule was updated.',
        channel: 'IN_APP',
        isRead: false,
        readAt: null,
        createdAt: new Date('2026-10-08T12:00:00.000Z'),
    };

    t.mock.method(Notification, 'find', (filter) => {
        assert.deepEqual(filter, {
            recipientUserId: 'student-user-id',
            channel: 'IN_APP',
        });

        return {
            sort(value) {
                assert.deepEqual(value, { createdAt: -1, _id: -1 });
                return this;
            },
            skip(value) {
                assert.equal(value, 20);
                return this;
            },
            limit(value) {
                assert.equal(value, 10);
                return this;
            },
            lean: async () => [notification],
        };
    });

    t.mock.method(Notification, 'countDocuments', async (filter) => {
        assert.deepEqual(filter, {
            recipientUserId: 'student-user-id',
            channel: 'IN_APP',
        });
        return 21;
    });

    const result = await listInAppNotifications({
        userId: 'student-user-id',
        page: 3,
        pageSize: 10,
    });

    assert.equal(result.data.length, 1);
    assert.equal(result.data[0].message, 'Your schedule was updated.');
    assert.equal(result.data[0].isRead, false);
    assert.deepEqual(result.meta, {
        page: 3,
        pageSize: 10,
        total: 21,
        totalPages: 3,
    });
});

test('event creation atomically deduplicates without changing an existing read notification', async (t) => {
    let stored;
    t.mock.method(Notification, 'findOneAndUpdate', async (filter, update, options) => {
        assert.deepEqual(filter, { recipientUserId: 'owner', channel: 'IN_APP', dedupeKey: 'event:1' });
        assert.equal(options.upsert, true);
        assert.equal(options.runValidators, true);
        assert.deepEqual(Object.keys(update), ['$setOnInsert']);
        if (stored) return stored;
        stored = { ...update.$setOnInsert };
        assert.equal(stored.deliveryStatus, 'sent');
        assert.ok(stored.sentAt instanceof Date);
        return stored;
    });
    const input = { recipientUserId: 'owner', type: 'SCHEDULE_PROCESSED', message: 'Ready.', dedupeKey: 'event:1' };
    assert.ok(await createStudentInAppNotification(input));
    stored.isRead = true;
    assert.equal(await createStudentInAppNotification(input), stored);
    assert.equal(stored.isRead, true);
});

test('dedupe index is unique per recipient/channel and excludes null keys', () => {
    const index = Notification.schema.indexes().find(([fields]) => fields.dedupeKey);
    assert.deepEqual(index[0], { recipientUserId: 1, channel: 1, dedupeKey: 1 });
    assert.equal(index[1].unique, true);
    assert.deepEqual(index[1].partialFilterExpression, { dedupeKey: { $type: 'string' } });
});

test('schedule event replay preserves read state while a new version creates a distinct event', async t => {
    const stored = new Map();
    t.mock.method(Notification, 'findOneAndUpdate', async (filter, update) => {
        const existing = stored.get(filter.dedupeKey);
        if (existing) return existing;
        const notification = { ...update.$setOnInsert };
        stored.set(filter.dedupeKey, notification);
        return notification;
    });
    const input = { recipientUserId: 'owner', type: 'SCHEDULE_PROCESSED', message: 'Ready.' };
    const assigned = await createStudentInAppNotification({ ...input, dedupeKey: 'schedule:one:processed:1' });
    assigned.isRead = true;
    const readAt = assigned.readAt = new Date();
    assert.equal(await createStudentInAppNotification({ ...input, dedupeKey: 'schedule:one:processed:1' }), assigned);
    const reassigned = await createStudentInAppNotification({ ...input, dedupeKey: 'schedule:one:processed:2' });
    assert.ok(reassigned);
    assert.equal(reassigned.isRead, false);
    assert.equal(assigned.isRead, true);
    assert.equal(assigned.readAt, readAt);
    assert.equal(stored.size, 2);
});

test('creation rejects missing recipient, type, or message', async () => {
    for (const input of [{}, { recipientUserId: 'owner' }, { recipientUserId: 'owner', type: 'EVENT' }]) {
        await assert.rejects(createStudentInAppNotification(input), { code: 'INVALID_NOTIFICATION' });
    }
});

test('mark-read hides another user, nonexistent IDs, and email notifications', async (t) => {
    const expected = { _id: 'private', recipientUserId: 'signed-in', channel: 'IN_APP' };
    t.mock.method(Notification, 'findOneAndUpdate', filter => {
        assert.deepEqual(filter, { ...expected, isRead: false });
        return { lean: async () => null };
    });
    t.mock.method(Notification, 'findOne', filter => {
        assert.deepEqual(filter, expected);
        return { lean: async () => null };
    });
    await assert.rejects(markInAppNotificationRead({ userId: 'signed-in', notificationId: 'private' }), {
        status: 404, code: 'NOTIFICATION_NOT_FOUND',
    });
});

test('mark-read preserves the timestamp when already read', async (t) => {
    const readAt = new Date();
    t.mock.method(Notification, 'findOneAndUpdate', () => ({ lean: async () => null }));
    t.mock.method(Notification, 'findOne', () => ({ lean: async () => ({ _id: 'id', isRead: true, readAt }) }));
    assert.deepEqual(await markInAppNotificationRead({ userId: 'owner', notificationId: 'id' }), {
        id: 'id', isRead: true, readAt,
    });
});

test('notification API rejects recipient injection and invalid IDs', () => {
    assert.equal(notificationListSchema.safeParse({ params: {}, query: { recipientUserId: 'other' }, body: {} }).success, false);
    assert.equal(notificationReadSchema.safeParse({ params: { notificationId: 'invalid' }, query: {}, body: {} }).success, false);
});

test('notification authentication rejects an anonymous request', async () => {
    let status;
    const res = { status(value) { status = value; return this; }, json(body) { return body; } };
    const result = await isAuthenticated({}, res, () => assert.fail('Anonymous access allowed'));
    assert.equal(status, 401);
    assert.equal(result.error.code, 'UNAUTHENTICATED');
});

function assignmentFixture(t, { studentType = 'NORMAL', existing = false, failNotification = false } = {}) {
    const session = {
        withTransaction: async callback => callback(),
        endSession: t.mock.fn(async () => {}),
    };
    t.mock.method(mongoose, 'startSession', async () => session);
    const student = { _id: 'student', userId: 'owner-user', studentType, major: 'CS', currentSemester: 3,
        save: async options => assert.equal(options.session, session) };
    t.mock.method(Student, 'findById', () => ({ session: async () => student }));
    const template = { _id: 'template', major: 'CS', semester: 3, studyGroupNumber: 2, courseAssignments: [] };
    t.mock.method(StandardScheduleTemplate, 'findOne', () => ({ session: async () => template }));
    const schedule = { _id: 'schedule', scheduleType: 'STANDARD', version: existing ? 1 : 0, courseAssignments: [],
        async save(options) { assert.equal(options.session, session); return this; } };
    t.mock.method(Schedule, 'findOne', () => ({ session: async () => existing ? schedule : null }));
    t.mock.method(Schedule, 'create', async (docs, options) => {
        assert.equal(options.session, session);
        return [{ ...docs[0], _id: 'schedule' }];
    });
    const notifications = t.mock.method(Notification, 'findOneAndUpdate', async (filter, update, options) => {
        assert.equal(options.session, session);
        assert.equal(filter.recipientUserId, 'owner-user');
        assert.equal(filter.dedupeKey, `schedule:schedule:processed:${existing ? 2 : 1}`);
        assert.equal(update.$setOnInsert.type, 'SCHEDULE_PROCESSED');
        assert.equal(update.$setOnInsert.relatedEntityId, 'schedule');
        assert.match(update.$setOnInsert.message, /study group 2/);
        if (failNotification) throw new Error('notification write failed');
        return { lastErrorObject: { updatedExisting: false }, value: update.$setOnInsert };
    });
    return { notifications, session };
}

for (const existing of [false, true]) {
    test(`standard schedule ${existing ? 'reassignment' : 'assignment'} notifies only its owner in the business transaction`, async t => {
        const { notifications, session } = assignmentFixture(t, { existing });
        const result = await assignStandardSchedule({ studentId: 'student', academicTermId: 'term', templateId: 'template' });
        assert.equal(result.state, 'PROCESSED');
        assert.equal(notifications.mock.callCount(), 1);
        assert.equal(session.endSession.mock.callCount(), 1);
    });
}

test('advising students cannot receive standard assignment notifications', async t => {
    const { notifications } = assignmentFixture(t, { studentType: 'ADVISING' });
    await assert.rejects(assignStandardSchedule({ studentId: 'student', academicTermId: 'term', templateId: 'template' }), {
        code: 'NORMAL_STUDENT_REQUIRED',
    });
    assert.equal(notifications.mock.callCount(), 0);
});

test('notification failure propagates out of the assignment transaction for rollback', async t => {
    const { session } = assignmentFixture(t, { failNotification: true });
    await assert.rejects(assignStandardSchedule({ studentId: 'student', academicTermId: 'term', templateId: 'template' }), /notification write failed/);
    assert.equal(session.endSession.mock.callCount(), 1);
});

test('mark-read only updates an unread in-app notification owned by that user', async (t) => {
    const readAt = new Date('2026-10-08T12:30:00.000Z');
    const notification = {
        _id: '222222222222222222222222',
        isRead: true,
        readAt,
    };

    t.mock.method(Notification, 'findOneAndUpdate', (filter, update, options) => {
        assert.deepEqual(filter, {
            _id: '222222222222222222222222',
            recipientUserId: 'student-user-id',
            channel: 'IN_APP',
            isRead: false,
        });
        assert.equal(update.$set.isRead, true);
        assert.ok(update.$set.readAt instanceof Date);
        assert.deepEqual(options, { new: true, runValidators: true });
        return { lean: async () => notification };
    });

    const result = await markInAppNotificationRead({
        userId: 'student-user-id',
        notificationId: '222222222222222222222222',
    });

    assert.deepEqual(result, {
        id: '222222222222222222222222',
        isRead: true,
        readAt,
    });
});

test('notification filtering uses the same account-scoped query for pagination and totals', async t => {
    let expected;
    t.mock.method(Notification, 'find', filter => {
        assert.deepEqual(filter, expected);
        return { sort() { return this; }, skip(count) { assert.equal(count, 20); return this; },
            limit(count) { assert.equal(count, 20); return this; }, async lean() { return []; } };
    });
    t.mock.method(Notification, 'countDocuments', async filter => {
        assert.deepEqual(filter, expected);
        return 23;
    });
    for (const value of ['true', 'false']) {
        const { query } = notificationListSchema.parse({ params: {}, body: {}, query: { page: '2', isRead: value } });
        expected = { recipientUserId: 'owner', channel: 'IN_APP', isRead: value === 'true' };
        assert.deepEqual((await listInAppNotifications({ userId: 'owner', ...query })).meta,
            { page: 2, pageSize: 20, total: 23, totalPages: 2 });
    }
    assert.equal(notificationListSchema.safeParse({ params: {}, body: {}, query: { isRead: 'yes' } }).success, false);
});
