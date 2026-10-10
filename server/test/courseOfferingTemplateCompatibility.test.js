import test from 'node:test';
import assert from 'node:assert/strict';
import { CourseOffering } from '../src/models/CourseOffering.js';
import { AcademicTerm } from '../src/models/AcademicTerm.js';
import { StandardScheduleTemplate } from '../src/models/StandardScheduleTemplate.js';
import { createStandardScheduleTemplate, updateStandardScheduleTemplatePublication } from '../src/services/standardScheduleTemplateService.js';

test('Req28 drafts accept unpublished offerings; Req29 publication requires every offering published', async (t) => {
  const input = { academicTermId: 'term', major: 'MET', semester: 1, studyGroupNumber: 1,
    courseAssignments: [{ courseOfferingId: 'offering', assignedSlotIds: ['slot'] }] };
  let published = false; let saves = 0;
  t.mock.method(AcademicTerm, 'findById', async () => ({ _id: 'term' }));
  t.mock.method(CourseOffering, 'findById', async () => ({ academicTermId: 'term', slots: [{ _id: 'slot' }], isPublished: published }));
  t.mock.method(StandardScheduleTemplate, 'findOne', async () => null);
  t.mock.method(StandardScheduleTemplate, 'create', async (value) => value);
  const draft = await createStandardScheduleTemplate(input);
  assert.equal(draft.publicationStatus, 'DRAFT');
  const stored = { ...draft, save: async () => { saves++; } };
  t.mock.method(StandardScheduleTemplate, 'findById', async () => stored);
  await assert.rejects(updateStandardScheduleTemplatePublication('template', 'PUBLISHED'), (error) => error.code === 'UNPUBLISHED_COURSE_OFFERING');
  assert.equal(stored.publicationStatus, 'DRAFT'); assert.equal(saves, 0);
  published = true;
  assert.equal((await updateStandardScheduleTemplatePublication('template', 'PUBLISHED')).publicationStatus, 'PUBLISHED');
  assert.equal(saves, 1);
});
