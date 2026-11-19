import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import { User } from '../src/models/User.js';
import { Notification } from '../src/models/Notification.js';
import notificationsRouter from '../src/routes/notifications.js';

const userId = '1'.repeat(24), otherId = '2'.repeat(24), notificationId = '3'.repeat(24);
const readAt = new Date('2026-11-11T12:00:00Z');
async function fixture(t, { role = 'STUDENT', active = true, anonymous = false, owned = true } = {}) {
    let isRead = false;
    const calls = [];
    const notice = () => ({ _id: notificationId, type: 'SLOT_CHANGE_DECIDED', message: 'Your request was decided.', isRead, readAt: isRead ? readAt : null });
    t.mock.method(User, 'findById', id => ({ select() { return this; }, lean: async () => {
        assert.equal(id, userId); return { _id: userId, role, accountStatus: active ? 'ACTIVE' : 'INACTIVE' };
    } }));
    const query = value => ({ sort() { return this; }, skip() { return this; }, limit() { return this; }, lean: async () => value });
    t.mock.method(Notification, 'find', filter => {
        const expected = { recipientUserId: userId, channel: 'IN_APP' };
        if (typeof filter.isRead === 'boolean') expected.isRead = filter.isRead;
        assert.deepEqual(filter, expected);
        calls.push('list');
        return query(owned && (filter.isRead === undefined || filter.isRead === isRead) ? [notice()] : []);
    });
    t.mock.method(Notification, 'countDocuments', async filter => {
        assert.equal(filter.recipientUserId, userId);
        return owned && (filter.isRead === undefined || filter.isRead === isRead) ? 1 : 0;
    });
    t.mock.method(Notification, 'findOneAndUpdate', (filter, update) => {
        assert.deepEqual(filter, { _id: notificationId, recipientUserId: userId, channel: 'IN_APP', isRead: false });
        assert.equal(update.$set.isRead, true); calls.push('update');
        const found = owned && !isRead;
        if (found) isRead = true;
        return query(found ? notice() : null);
    });
    t.mock.method(Notification, 'findOne', filter => {
        assert.deepEqual(filter, { _id: notificationId, recipientUserId: userId, channel: 'IN_APP' });
        return query(owned ? notice() : null);
    });
    const app = express(); app.use(express.json());
    app.use((req, _res, next) => { req.session = anonymous ? {} : { userId }; next(); });
    app.use('/notifications', notificationsRouter);
    app.use((error, _req, res, _next) => res.status(error.status || 500).json({ error: error.code || error.message }));
    const server = app.listen(0, '127.0.0.1');
    await new Promise((resolve, reject) => { server.once('listening', resolve); server.once('error', reject); });
    t.after(() => new Promise(resolve => server.close(resolve)));
    return { calls, request: (path = '', options) => fetch(`http://127.0.0.1:${server.address().port}/notifications${path}`, options) };
}
for (const role of ['STUDENT', 'ADVISOR', 'COORDINATOR', 'ADMINISTRATOR']) test(`notification HTTP: ${role} sees and marks only their own events`, async t => {
    const f = await fixture(t, { role });
    const listed = await f.request(); assert.equal(listed.status, 200);
    assert.equal((await listed.json()).data[0].id, notificationId);
    const first = await f.request(`/${notificationId}/read`, { method: 'PATCH' }); assert.equal(first.status, 200);
    const saved = await first.json(); assert.equal(saved.data.isRead, true);
    const repeated = await f.request(`/${notificationId}/read`, { method: 'PATCH' });
    assert.deepEqual(await repeated.json(), saved);
});
for (const options of [{ anonymous: true }, { active: false }]) test(`notification HTTP denies inactive/anonymous users ${JSON.stringify(options)}`, async t => {
    const f = await fixture(t, options);
    assert.equal((await f.request()).status, 401);
    assert.equal((await f.request(`/${notificationId}/read`, { method: 'PATCH' })).status, 401);
    assert.equal(f.calls.length, 0);
});
test('notification HTTP does not expose another recipient or allow recipient injection', async t => {
    const f = await fixture(t, { owned: false });
    const response = await f.request(); assert.deepEqual((await response.json()).data, []);
    assert.equal((await f.request(`/${notificationId}/read`, { method: 'PATCH' })).status, 404);
    for (const query of [`?recipientUserId=${otherId}`, '?page=0', '?pageSize=101']) assert.equal((await f.request(query)).status, 400);
    assert.equal((await f.request('/invalid/read', { method: 'PATCH' })).status, 400);
    assert.equal((await f.request(`/${notificationId}/read`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ recipientUserId: otherId }) })).status, 400);
});

test('notification HTTP filters records and totals by the requested read state', async t => {
    const f = await fixture(t, { role: 'COORDINATOR' });
    const state = async value => {
        const result = await f.request(`?isRead=${value}&page=1&pageSize=1`);
        assert.equal(result.status, 200);
        const { data, meta } = await result.json();
        assert.equal(meta.total, data.length);
        assert.equal(meta.totalPages, data.length);
        return data.map(item => item.id);
    };
    assert.deepEqual(await state(false), [notificationId]);
    assert.deepEqual(await state(true), []);
    assert.equal((await f.request(`/${notificationId}/read`, { method: 'PATCH' })).status, 200);
    assert.deepEqual(await state(false), []);
    assert.deepEqual(await state(true), [notificationId]);
    assert.equal((await f.request('?isRead=invalid')).status, 400);
});
