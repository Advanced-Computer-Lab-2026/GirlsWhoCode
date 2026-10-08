import test from 'node:test';
import assert from 'node:assert/strict';
import { Notification } from '../models/Notification.js';
import {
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