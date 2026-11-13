import test from 'node:test';
import assert from 'node:assert/strict';
import { recurringEventForSlot, planCalendarEvents } from './calendarSyncPolicy.js';

const slot = { _id: 'slot-7', day: 1, type: 'LECTURE', groupNumber: 2, startTime: '09:00', endTime: '10:30', room: 'C7.201' };
const base = { studentId: 'student-1', scheduleId: 'schedule-1', offeringId: 'offering-1', slot, course: { courseCode: 'CSEN704', name: 'Advanced Computer Lab' }, instructors: [{ fullName: 'Dr. Test' }], teachingStartDate: new Date('2026-10-01T00:00:00.000Z'), teachingEndDate: new Date('2026-10-31T00:00:00.000Z') };

test('first Monday in term and exactly four recurring events, Cairo zone', () => {
  const { event, mapping } = recurringEventForSlot(base);
  assert.equal(event.start.dateTime, '2026-10-05T09:00:00');
  assert.equal(event.end.dateTime, '2026-10-05T10:30:00');
  assert.equal(event.start.timeZone, 'Africa/Cairo');
  assert.deepEqual(event.recurrence, ['RRULE:FREQ=WEEKLY;COUNT=4']);
  assert.match(event.summary, /CSEN704.*Advanced Computer Lab.*LECTURE/);
  assert.match(event.description, /Instructor: Dr. Test/);
  assert.match(event.description, /Room: C7.201/);
  assert.equal(event.location, 'C7.201');
  assert.match(mapping.externalEventId, /^acl[0-9a-f]{48}$/);
  assert.equal(event.id, recurringEventForSlot(base).event.id);
});

test('Sunday follows Monday=1 through Sunday=7 and respects boundary', () => {
  const result = recurringEventForSlot({ ...base, slot: { ...slot, day: 7 }, teachingStartDate: '2026-11-01', teachingEndDate: '2026-11-01' });
  assert.equal(result.event.start.dateTime, '2026-11-01T09:00:00');
  assert.equal(result.event.recurrence[0], 'RRULE:FREQ=WEEKLY;COUNT=1');
  assert.equal(recurringEventForSlot({ ...base, slot: { ...slot, day: 1 }, teachingStartDate: '2026-11-01', teachingEndDate: '2026-11-01' }), null);
});

test('slots across Cairo DST changes retain local time with zone', () => {
  const result = recurringEventForSlot({ ...base, teachingStartDate: '2027-03-20', teachingEndDate: '2027-05-20' });
  assert.equal(result.event.start.timeZone, 'Africa/Cairo');
  assert.equal(result.event.start.dateTime.slice(-8), '09:00:00');
});

test('rejects invalid time, reversed time, day or teaching interval', () => {
  for (const broken of [
    { ...base, slot: { ...slot, startTime: '25:00' } },
    { ...base, slot: { ...slot, endTime: '08:00' } },
    { ...base, slot: { ...slot, day: 0 } },
    { ...base, teachingEndDate: '2026-09-01' },
  ]) assert.throws(() => recurringEventForSlot(broken), { status: 409 });
});

test('plan requires processed schedule and all linked slots, no silent partial data', () => {
  const schedule = { _id: 'schedule-1', state: 'PROCESSED', academicTermId: 'term-1', courseAssignments: [{ courseOfferingId: 'offer-1', assignedSlotIds: ['slot-7'] }] };
  const offering = { _id: 'offer-1', academicTermId: 'term-1', courseId: 'course-1', slots: [slot] };
  const term = { teachingStartDate: '2026-10-01', teachingEndDate: '2026-10-31' };
  const inputs = { studentId: 'student-1', schedule, term, offerings: [offering], courses: [{ _id: 'course-1', ...base.course }], instructors: [] };
  assert.equal(planCalendarEvents(inputs).length, 1);
  assert.throws(() => planCalendarEvents({ ...inputs, schedule: { ...schedule, state: 'DRAFT' } }), { code: 'SCHEDULE_NOT_PROCESSED' });
  assert.throws(() => planCalendarEvents({ ...inputs, offerings: [] }), { code: 'INCOMPLETE_SCHEDULE' });
  assert.throws(() => planCalendarEvents({ ...inputs, offerings: [{ ...offering, slots: [] }] }), { code: 'INCOMPLETE_SCHEDULE' });
});
