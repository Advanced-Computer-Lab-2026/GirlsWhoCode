import test from 'node:test';
import assert from 'node:assert/strict';
import { validateAcademicTermList } from '../src/features/student-scheduling/academicTermPayload.js';
import { canRequestAdvisingSlotChange } from '../src/features/student-scheduling/studentTimetableLayout.js';

const valid = [{ _id: 'abc', academicYear: '2026-2027', season: 'WINTER' }];
test('valid academic-term records remain usable', () => assert.deepEqual(validateAcademicTermList(valid), valid));
test('legitimate empty term list is distinct from a malformed response', () => assert.deepEqual(validateAcademicTermList([]), []));
test('object payload is never silently treated as an empty term list', () => assert.throws(() => validateAcademicTermList({ data: valid }), /not a list/));
test('null response is not a valid empty term list', () => assert.throws(() => validateAcademicTermList(null), /not a list/));
test('invalid term fields produce an error state', () => assert.throws(() => validateAcademicTermList([{_id: 'x'}]), /invalid records/));
test('valid deadline permits a review-ready request', () => assert.equal(canRequestAdvisingSlotChange({state: 'READY_FOR_STUDENT_REVIEW'}, '2026-11-20', '2026-11-13'), true));
test('processed and draft schedules cannot request changes', () => {
  for (const state of ['PROCESSED', 'DRAFT', 'REOPENED']) assert.equal(canRequestAdvisingSlotChange({state}, '2026-11-20', '2026-11-13'), false);
});
test('expired advising deadline blocks slot changes', () => assert.equal(canRequestAdvisingSlotChange({state: 'READY_FOR_STUDENT_REVIEW'}, '2026-11-12', '2026-11-13'), false));
