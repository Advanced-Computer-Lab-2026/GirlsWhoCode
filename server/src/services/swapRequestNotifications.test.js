import test from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { AcademicTerm } from '../models/AcademicTerm.js';
import { CourseOffering } from '../models/CourseOffering.js';
import { Notification } from '../models/Notification.js';
import { Schedule } from '../models/Schedule.js';
import { StandardScheduleTemplate } from '../models/StandardScheduleTemplate.js';
import { Student } from '../models/Student.js';
import { SwapRequest } from '../models/SwapRequest.js';
import { submitSwapRequest, completeSwapRequest } from './swapRequestService.js';

function fixture(t, { failNotification = false, failSchedule = false, incompatible = false, alreadyCompleted = false, retry = false, failSecondNotification = false, failRequest = false, expired = false } = {}) {
    const students = [{ _id: 'a', userId: 'user-a', studentType: 'NORMAL' }, { _id: 'b', userId: 'user-b', studentType: 'NORMAL' }];
    const term = { _id: 'term', wholeScheduleSwapDeadline: new Date(expired ? '2000-01-01' : '2099-01-01') };
    const templates = ['ta', 'tb'].map((_id, i) => ({ _id, studyGroupNumber: i + 1, courseAssignments: [{ courseOfferingId: 'off' }] }));
    const offering = { _id: 'off', academicTermId: 'term', isPublished: true, courseId: { courseCode: 'CS1' }, slots: [{ _id: 'slot', startTime: '09:00', endTime: '10:00', day: 1 }] };
    const schedules = students.map((student, i) => ({ _id: `schedule-${student._id}`, studentId: student._id, scheduleType: "STANDARD", state: "PROCESSED", standardTemplateId: templates[i]._id, courseAssignments: [{ courseOfferingId: 'off', assignedSlotIds: ['slot'], selectionType: 'MANDATORY' }] }));
    let request = { _id: 'request', requesterStudentId: 'a', academicTermId: 'term', sourceTemplateId: 'ta', desiredTemplateIds: ['tb'], status: alreadyCompleted ? 'COMPLETED' : 'OPEN' };
    const notifications = new Map();
    const calls = [];
    let committed = false, ended = false, scheduleWrites = 0;
    const session = {
        async withTransaction(callback) {
            try {
                await callback();
                // Simulate a driver callback retry; the upsert must preserve one event per recipient.
                if (retry) await callback();
                committed = true;
            } catch (error) { notifications.clear(); throw error; }
        },
        async endSession() { ended = true; },
    };
    function query(value) {
        return { select() { return this; }, populate() { this.populated = true; return this; }, sort() { return this; }, session(value) { assert.ok(value === session || value === null); return this; }, async lean() { return typeof value === 'function' ? value(this) : value; } };
    }
    t.mock.method(mongoose, 'startSession', async () => session);
    const workflowUpdates = [];
    t.mock.method(Student, 'updateOne', async (filter, { $set }, options) => {
        assert.equal(options.session, session);
        workflowUpdates.push([filter._id, $set.workflowStatus, $set.blockingStep]);
        return { matchedCount: 1 };
    });
    t.mock.method(SwapRequest, 'exists', () => ({ session: async () => null }));
    t.mock.method(Student, 'findById', (id) => query(students.find((student) => student._id === id)));
    t.mock.method(Student, 'find', (filter) => {
        assert.equal(filter.studentType, 'NORMAL');
        return query(filter._id.$in.length === 1 ? [students[1]] : students);
    });
    t.mock.method(AcademicTerm, 'findById', () => query(term));
    t.mock.method(StandardScheduleTemplate, 'findOne', (filter) => query(templates.find((template) => template._id === filter._id)));
    t.mock.method(StandardScheduleTemplate, 'find', (filter) => query(templates.filter((template) => filter._id.$in.includes(template._id))));
    t.mock.method(CourseOffering, 'find', () => query([offering]));
    t.mock.method(Schedule, 'find', (filter) => {
        assert.equal(filter.academicTermId, 'term');
        assert.equal(filter.state, 'PROCESSED');
        assert.equal(filter.scheduleType, 'STANDARD');
        assert.deepEqual(filter.standardTemplateId, { $in: ['tb'] });
        assert.deepEqual(filter.studentId, { $ne: 'a' });
        return query([{ studentId: 'b' }]);
    });
    t.mock.method(Schedule, 'findOne', (filter) => query((q) => {
        const schedule = schedules.find((item) => item.studentId === filter.studentId);
        if (!q.populated) return schedule;
        const populatedOffering = incompatible && filter.studentId === 'b' ? { ...offering, courseId: { courseCode: 'OTHER' } } : offering;
        return { ...schedule, courseAssignments: [{ ...schedule.courseAssignments[0], courseOfferingId: populatedOffering }] };
    }));
    t.mock.method(Schedule, 'updateOne', async (_filter, _update, options) => { assert.equal(options.session, session); scheduleWrites++; return { modifiedCount: failSchedule ? 0 : 1 }; });
    t.mock.method(SwapRequest, 'findOne', (filter) => query(filter._id ? request : null));
    t.mock.method(SwapRequest, 'findById', () => query(request));
    t.mock.method(SwapRequest, 'find', () => query([request]));
    t.mock.method(SwapRequest, 'create', async (documents, options) => { assert.equal(options.session, session); if (failRequest) throw new Error('request write failed'); request = { ...documents[0], _id: 'request' }; return [request]; });
    t.mock.method(SwapRequest, 'updateOne', async (_filter, _update, options) => { assert.equal(options.session, session); return { modifiedCount: 1 }; });
    t.mock.method(Notification, 'findOneAndUpdate', async (filter, update, options) => {
        assert.equal(options.session, session);
        assert.equal(options.upsert, true);
        assert.deepEqual(Object.keys(update), ['$setOnInsert']);
        calls.push(filter);
        if (failNotification || (failSecondNotification && calls.length === 2)) throw new Error('notification unavailable');
        const key = `${filter.recipientUserId}:${filter.dedupeKey}`;
        const existing = notifications.has(key);
        if (!existing) notifications.set(key, update.$setOnInsert);
        return { lastErrorObject: { updatedExisting: existing }, value: notifications.get(key) };
    });
    return { notifications, calls, workflowUpdates, get committed() { return committed; }, get ended() { return ended; }, get scheduleWrites() { return scheduleWrites; } };
}
const submit = () => submitSwapRequest({ actor: 'normal_student', currentStudentId: 'a', termId: 'term', desiredTemplateIds: ['tb'] });
const complete = () => completeSwapRequest({ actor: 'normal_student', currentStudentId: 'b', requestId: 'request' });

test('opening a swap notifies the eligible destination student, without requester identity', async (t) => {
    const state = fixture(t);
    await submit();
    assert.deepEqual(state.workflowUpdates, [['a', 'swap_request_open', 'SWAP_MATCH_REQUIRED']]);
    assert.deepEqual(state.calls.map((call) => call.recipientUserId), ['user-b']);
    const [notification] = state.notifications.values();
    assert.equal(notification.type, 'GROUP_SWAP_OPEN');
    assert.equal(notification.relatedEntityId, 'request');
    assert.equal(notification.dedupeKey, 'swap:request:open');
    assert.ok(!notification.message.includes('user-a'));
    assert.ok(state.committed && state.ended);
});

test('opening does not notify destination students with different registered courses', async (t) => {
    const state = fixture(t, { incompatible: true });
    await submit();
    assert.equal(state.calls.length, 0);
    assert.ok(state.committed);
});

for (const [name, action] of [['opening', submit], ['completion', complete]]) {
    test(`${name} propagates notification failure and ends the aborted session`, async (t) => {
        const state = fixture(t, { failNotification: true });
        await assert.rejects(action(), /notification unavailable/);
        assert.equal(state.committed, false);
        assert.equal(state.notifications.size, 0);
        assert.equal(state.ended, true);
    });
    test(`${name} replays deduplicate per request and recipient`, async (t) => {
        const state = fixture(t, { retry: true });
        await action();
        assert.equal(state.notifications.size, name === 'opening' ? 1 : 2);
    });
}

test('completion notifies both participant user IDs inside the schedule transaction', async (t) => {
    const state = fixture(t);
    await complete();
    assert.deepEqual(state.workflowUpdates, [['a', 'swap_completed', null], ['b', 'swap_completed', null]]);
    assert.deepEqual(state.calls.map((call) => call.recipientUserId).sort(), ['user-a', 'user-b']);
    assert.equal(state.scheduleWrites, 2);
    for (const notification of state.notifications.values()) {
        assert.equal(notification.type, 'GROUP_SWAP_COMPLETED');
        assert.equal(notification.dedupeKey, 'swap:request:completed');
    }
    assert.ok(state.committed && state.ended);
});

test('failed conditional schedule update produces no completion notifications', async (t) => {
    const state = fixture(t, { failSchedule: true });
    await assert.rejects(complete(), { code: 'SCHEDULE_CHANGED' });
    assert.equal(state.calls.length, 0);
    assert.equal(state.committed, false);
});

test('already completed request produces no duplicate notifications', async (t) => {
    const state = fixture(t, { alreadyCompleted: true });
    await assert.rejects(complete(), { code: 'SWAP_REQUEST_NOT_OPEN' });
    assert.equal(state.calls.length, 0);
});


test('failure delivering to the second participant aborts the whole completion transaction', async (t) => {
    const state = fixture(t, { failSecondNotification: true });
    await assert.rejects(complete(), /notification unavailable/);
    assert.equal(state.calls.length, 2);
    assert.equal(state.notifications.size, 0);
    assert.equal(state.committed, false);
    assert.ok(state.ended);
});

test('failed request creation does not notify any student', async (t) => {
    const state = fixture(t, { failRequest: true });
    await assert.rejects(submit(), /request write failed/);
    assert.equal(state.calls.length, 0);
    assert.equal(state.committed, false);
    assert.ok(state.ended);
});

test('expired submission does not emit an open event', async (t) => {
    const state = fixture(t, { expired: true });
    await assert.rejects(submit(), { code: 'SWAP_DEADLINE_PASSED' });
    assert.equal(state.calls.length, 0);
});

test('non-student actors cannot emit swap events', async (t) => {
    const state = fixture(t);
    await assert.rejects(submitSwapRequest({ actor: 'coordinator', currentStudentId: 'a' }), { code: 'FORBIDDEN' });
    await assert.rejects(completeSwapRequest({ actor: 'advisor', currentStudentId: 'b', requestId: 'request' }), { code: 'FORBIDDEN' });
    assert.equal(state.calls.length, 0);
});
