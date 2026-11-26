import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildStudentTimetable, canRequestAdvisingSlotChange, formatClassTime, compactBuilderGeometry,
} from '../src/features/student-scheduling/studentTimetableLayout.js';

const event = (slotId, day, startMinute, endMinute, type = 'LECTURE') => ({
  slotId, day, startMinute, endMinute, type, groupNumber: 1, room: 'C5.01',
});
const schedule = slots => ({ state: 'PROCESSED', courses: [{ courseCode: 'CSEN701', courseName: 'Embedded Systems', courseOfferingId: 'a', slots }] });

test('retains original university day numbering (Monday 1, Sunday 7)', () => {
  const result = buildStudentTimetable(schedule([event('sun', 7, 600, 660), event('mon', 1, 540, 630)]));
  assert.equal(result.days[0].label, 'Monday');
  assert.equal(result.days[0].events[0].slotId, 'mon');
  assert.equal(result.days[6].label, 'Sunday');
  assert.equal(result.days[6].events[0].slotId, 'sun');
});

test('places simultaneous classes side by side without dropping either', () => {
  const result = buildStudentTimetable(schedule([event('a', 2, 540, 660), event('b', 2, 600, 720)]));
  const [a, b] = result.days[1].events;
  assert.equal(a.lanes, 2); assert.equal(b.lanes, 2);
  assert.notEqual(a.lane, b.lane);
});

test('back-to-back classes reuse the full available lane', () => {
  const result = buildStudentTimetable(schedule([event('a', 3, 540, 600), event('b', 3, 600, 660)]));
  assert.ok(result.days[2].events.every(item => item.lanes === 1));
});

test('overlap clusters do not unnecessarily shrink later classes', () => {
  const result = buildStudentTimetable(schedule([event('a', 1, 540, 600), event('b', 1, 550, 610), event('c', 1, 720, 780)]));
  assert.deepEqual(result.days[0].events.map(item => item.lanes), [2, 2, 1]);
});

test('classroom time bounds and days off are derived from valid slots', () => {
  const input = { ...schedule([event('a', 3, 390, 450), event('bad', 9, 600, 630)]), daysOff: [7] };
  const result = buildStudentTimetable(input);
  assert.equal(result.events.length, 1);
  assert.equal(result.startMinute, 360);
  assert.equal(result.endMinute, 480);
  assert.equal(result.days[6].isDayOff, true);
  assert.equal(formatClassTime(390), '06:30');
});

test('slot requests are available only during the review period', () => {
  const ready = { state: 'READY_FOR_STUDENT_REVIEW' };
  assert.equal(canRequestAdvisingSlotChange(ready, '2026-11-13', '2026-11-13'), true);
  assert.equal(canRequestAdvisingSlotChange(ready, '2026-11-12', '2026-11-13'), false);
  assert.equal(canRequestAdvisingSlotChange({ state: 'PROCESSED' }, '2026-11-13', '2026-11-13'), false);
  assert.equal(canRequestAdvisingSlotChange(ready, null, '2026-11-13'), false);
});

test('sparse schedules size the timetable to actual class hours, without a scroll-only buffer', () => {
  const result = buildStudentTimetable(schedule([event('a', 1, 480, 600), event('b', 1, 600, 720)]));
  assert.equal(result.startMinute, 480);
  assert.equal(result.endMinute, 720);
  assert.equal(result.height, 4 * 64);
});

test('an empty processed term does not reserve a whole day of blank calendar', () => {
  const result = buildStudentTimetable({ state:'PROCESSED', courses: [], daysOff:[1,2,3,4,5,6,7] });
  assert.equal(result.events.length, 0);
  assert.equal(result.height, 2 * 64);
  assert.equal(result.days.length, 7);
});


test('compact builder uses five fixed two-hour blocks and precise partial-hour positions', () => {
  const layout = buildStudentTimetable(schedule([event('partial', 2, 630, 690)]), {startMinute:480,endMinute:1080});
  const compact = compactBuilderGeometry(layout);
  assert.equal(compact.height, 360);
  assert.equal(compact.blocks.length, 5);
  assert.deepEqual(compact.blocks.map(b => b.start), [480,600,720,840,960]);
  assert.deepEqual(compact.event(layout.events[0]), {top:90,height:36});
});
test('compact builder handles extended hours, partial final block and empty schedule', () => {
  const compact = compactBuilderGeometry(buildStudentTimetable({courses:[]}, {startMinute:420,endMinute:1200}));
  assert.equal(compact.height,468);
  assert.equal(compact.blocks.at(-1).end,1200);
  assert.equal(compact.blocks.at(-1).height,36);
});
