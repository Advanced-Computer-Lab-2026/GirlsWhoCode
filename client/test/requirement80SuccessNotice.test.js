// Contract regression test for the Req 80 success feedback wiring.
// A ready transition hides the DRAFT-only validation panel; the confirmation
// must therefore live in the staff page, not inside that panel.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const page = readFileSync(new URL('../src/pages/StaffStudentSchedulingPage.jsx', import.meta.url), 'utf8');
const panel = readFileSync(new URL('../src/features/student-scheduling/AdvisingDraftValidationPanel.jsx', import.meta.url), 'utf8');

test('Req 80: success callback persists notification at staff-page level before refresh', () => {
  assert.match(page, /setReadyNotice\(\{ key: `\$\{studentId\}:\$\{selectedTermId\}` \}\)/);
  assert.match(page, /setReadyNotice\([^;]+;\s*setRetry\(value => value \+ 1\)/);
});

test('Req 80: parent success message exists outside the DRAFT-only validation panel', () => {
  const noticePosition = page.indexOf('readyNotice?.key ===');
  const draftPanelPosition = page.indexOf('<AdvisingDraftValidationPanel');
  assert.ok(noticePosition > -1 && draftPanelPosition > -1 && noticePosition < draftPanelPosition);
  assert.match(page, /Advising schedule marked ready for student review successfully/);
  assert.match(page, /setReadyNotice\(null\)/);
});

test('Req 80: panel calls parent only after successful API transition', () => {
  const call = panel.indexOf('await markAdvisingDraftReady(studentId, termId)');
  const callback = panel.indexOf('onReady?.()');
  assert.ok(call >= 0 && callback > call);
});
