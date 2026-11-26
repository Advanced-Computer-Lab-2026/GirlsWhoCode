import test from 'node:test';
import assert from 'node:assert/strict';
import { compatibleTemplateDrafts, readAssignmentRecovery, templatePublicationIssues } from '../src/features/student-group-assignment/templateRecovery.js';

const cohort = { termId: 'b'.repeat(24), mode: 'reassign', major: 'CS', semester: '5' };
const draft = { academicTermId: cohort.termId, major: 'CS', semester: 5, publicationStatus: 'DRAFT' };
const complete = { ...draft, courseAssignments: [{ courseOfferingId: 'offering', assignedSlotIds: ['slot'] }] };
const offering = { _id: 'offering', isPublished: true, slots: [{ _id: 'slot' }] };

test('recovery accepts contextual handoff data and rejects a missing or invalid cohort', () => {
  assert.deepEqual(readAssignmentRecovery(cohort), { ...cohort, termLabel: '' });
  assert.equal(readAssignmentRecovery({ ...cohort, major: undefined }), null);
  assert.equal(readAssignmentRecovery({ ...cohort, termId: 'invalid' }), null);
});

test('draft choices exclude published or mismatched cohort templates', () => {
  assert.deepEqual(compatibleTemplateDrafts([draft, complete, {...draft, semester: 6},
    {...complete, publicationStatus: 'PUBLISHED'}], cohort), [draft, complete]);
});

test('publication guidance identifies missing courses, invalid slots and unpublished offerings', () => {
  assert.match(templatePublicationIssues(draft, [offering]).join(' '), /Add at least one course/);
  assert.match(templatePublicationIssues(complete, []).join(' '), /no longer available/);
  assert.match(templatePublicationIssues(complete, [{...offering, slots: []}]).join(' '), /valid slots/);
  assert.match(templatePublicationIssues(complete, [{...offering, isPublished: false}]).join(' '), /Administrator/);
  assert.deepEqual(templatePublicationIssues(complete, [offering]), []);
});
