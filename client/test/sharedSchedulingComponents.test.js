import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { buildStudentTimetable as sharedBuilder } from '../src/components/scheduling/weeklyTimetableLayout.js';
import { buildStudentTimetable as compatBuilder } from '../src/features/student-scheduling/studentTimetableLayout.js';

const componentSource = path => readFileSync(fileURLToPath(new URL(`../src/components/scheduling/${path}`, import.meta.url)), 'utf8');
const featureSource = path => readFileSync(fileURLToPath(new URL(`../src/features/student-scheduling/${path}`, import.meta.url)), 'utf8');
const sample = {
  state: 'PROCESSED', daysOff: [2,3,4,5,6,7],
  courses: [{courseOfferingId: 'off1',courseCode:'CSEN501',courseName:'Computer Science',slots:[
    { slotId:'lect1', type:'LECTURE', groupNumber:30, day:1, startMinute:480,endMinute:570,room:'C1.1' },
    { slotId:'lab1', type:'LAB',groupNumber:31,day:1,startMinute:600,endMinute:720,room:'C1.2' },
  ]}],
};

test('shared timetable calculates identical geometry to previous student entrypoint', () => {
  assert.deepEqual(sharedBuilder(sample), compatBuilder(sample));
  assert.equal(sharedBuilder(sample).events.length,2);
  assert.equal(sharedBuilder(sample).days.length,7);
});

test('role-neutral timetable accepts same schedule shape for normal student, advising and staff read-only viewers', () => {
  for (const actor of ['normal-student','advising-student','advisor-readonly','coordinator-readonly','administrator-readonly']) {
    const result = sharedBuilder({...sample, viewer: actor});
    assert.equal(result.events[0].courseCode,'CSEN501');
    assert.equal(result.days.filter(day => !day.events.length).length,6);
  }
});

test('shared scheduling display modules do not import feature APIs or role-specific controllers', () => {
  for (const name of ['WeeklyTimetable.jsx','ClassDetailsCard.jsx','RequestHistoryList.jsx','ScheduleHeader.jsx','ScheduleStatusIndicator.jsx','AcademicTermSelector.jsx','ScheduleWaitingState.jsx','GoogleCalendarConnectionMenu.jsx']) {
    const src = componentSource(name);
    assert.doesNotMatch(src,/from\s+['"][^'"]*\/(?:api|services)\//, `${name} must not call backend services`);
    assert.doesNotMatch(src,/\b(?:isAdvisingStudent|isNormalStudent|isAdvisor|isCoordinator|isAdministrator)\b/, `${name} should not branch on roles`);
  }
});

test('slot-change mutation and guards stay in the advising feature controller, not the shared request display', () => {
  const controller = featureSource('SlotChangeRequestsPanel.jsx');
  const shared = componentSource('RequestHistoryList.jsx');
  assert.match(controller,/canRequestAdvisingSlotChange/);
  assert.match(controller,/createSlotChangeRequest/);
  assert.match(controller,/withdrawSlotChangeRequest/);
  assert.doesNotMatch(shared,/createSlotChangeRequest|withdrawSlotChangeRequest|canRequestAdvisingSlotChange/);
});

test('Google OAuth state and backend callbacks remain in their original controller', () => {
  const controller = featureSource('CalendarSyncPanel.jsx');
  const view = componentSource('GoogleCalendarConnectionMenu.jsx');
  assert.match(controller,/startGoogleConnection\(/);
  assert.match(controller,/synchronizeCalendar\(/);
  assert.match(controller,/disconnectGoogleCalendar\(/);
  assert.doesNotMatch(view,/startGoogleConnection\(|synchronizeCalendar\(|disconnectGoogleCalendar\(/);
  assert.match(view,/onConnect|onSync|onDisconnect/);
});

test('shared weekly view has no nested vertical scrolling, preserves Week choice and prints the full schedule', () => {
  const src=componentSource('WeeklyTimetable.jsx');
  assert.doesNotMatch(src,/overflow-y-auto|overflow-scroll/);
  assert.match(src,/overflow-x-auto/); // Horizontal overflow only on narrow viewports; never auto-switch to List.
  assert.match(src,/hidden print:block/);
  assert.match(src,/print:hidden/);
});
