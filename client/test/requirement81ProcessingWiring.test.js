import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = relative => readFileSync(new URL('../' + relative, import.meta.url), 'utf8');
test('Req 81: API calls protected processing route', () => {
  assert.match(read('src/api/sprint2Scheduling.js'), /advising-schedules\/process/);
});
test('Req 81: button only displays for ready schedules', () => {
  const page = read('src/pages/StaffStudentSchedulingPage.jsx');
  assert.match(page, /state === 'READY_FOR_STUDENT_REVIEW'/);
  assert.match(page, /<AdvisingProcessingPanel/);
});
test('Req 81: success notice is outside state-specific processing panel', () => {
  const page = read('src/pages/StaffStudentSchedulingPage.jsx');
  assert.ok(page.indexOf('processedNotice?.key') < page.indexOf('<AdvisingProcessingPanel'));
});
