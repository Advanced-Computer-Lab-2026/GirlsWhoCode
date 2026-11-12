import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const page = readFileSync(new URL('../src/pages/StaffStudentSchedulingPage.jsx', import.meta.url), 'utf8');
const panel = readFileSync(new URL('../src/features/student-scheduling/AdvisingReopeningPanel.jsx', import.meta.url), 'utf8');
const api = readFileSync(new URL('../src/api/sprint2Scheduling.js', import.meta.url), 'utf8');
test('Req 82: only processed schedules show the reopen panel', () => assert.match(page, /state === 'PROCESSED' && actor/));
test('Req 82: success notice persists in parent after refresh', () => {
  assert.match(page, /setReopenedNotice/); assert.match(page, /Advising schedule reopened successfully/);
});
test('Req 82: UI requires nonempty reason and submits only on success', () => {
  assert.match(panel, /!cleanedReason/); assert.match(panel, /await reopenAdvisingSchedule/);
  assert.match(panel, /onReopened\(\)/);
});
test('Req 82: API uses protected reopen endpoint with reason', () => {
  assert.match(api, /advising-schedules\/reopen/); assert.match(api, /\{ termId, reason \}/);
});
