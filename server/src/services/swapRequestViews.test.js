import test from 'node:test';
import assert from 'node:assert/strict';
import { Student } from '../models/Student.js';
import { AcademicTerm } from '../models/AcademicTerm.js';
import { Schedule } from '../models/Schedule.js';
import { StandardScheduleTemplate } from '../models/StandardScheduleTemplate.js';
import { SwapRequest } from '../models/SwapRequest.js';
import { listEligibleSwapRequests, listMySwapRequests } from './swapRequestService.js';

const group = (number) => ({ major: 'DMET', semester: 7, studyGroupNumber: number });
function matches(doc, filter) {
  return Object.entries(filter).every(([key, value]) => {
    if (key === '$or') return value.some(branch => matches(doc, branch));
    if (value && typeof value === 'object') {
      if ('$ne' in value) return String(doc[key]) !== String(value.$ne);
      if ('$in' in value) return value.$in.map(String).includes(String(doc[key]));
    }
    return Array.isArray(doc[key]) ? doc[key].map(String).includes(String(value)) : String(doc[key]) === String(value);
  });
}
function fixture(t, { desired = ['g10', 'g30'], mutatedTemplates = false, requesterState = 'PROCESSED', incompatible = false } = {}) {
  const templates = [10, 24, 30].map(number => ({ _id: `g${number}`, academicTermId: 'term', publicationStatus: 'PUBLISHED', ...group(mutatedTemplates ? number + 100 : number) }));
  const offering = { _id: 'off', academicTermId: 'term', isPublished: true, courseId: { courseCode: 'DMET701', name: 'Media', creditHours: 4 }, slots: [{ _id: 'slot', day: 1, type: 'LECTURE', groupNumber: 24, startTime: '09:00', endTime: '10:00', room: 'A' }] };
  const schedules = ['tarek', 'adam', 'casey', 'outsider'].map((studentId, i) => ({ studentId, academicTermId: 'term', scheduleType: 'STANDARD', state: i === 0 ? requesterState : 'PROCESSED', standardTemplateId: i === 0 ? 'g24' : i === 3 ? 'g30' : 'g10', courseAssignments: [{ assignedSlotIds: ['slot'], courseOfferingId: incompatible && i === 0 ? { ...offering, courseId: { ...offering.courseId, courseCode: 'OTHER' } } : offering }] }));
  const completed = { _id: 'completed', academicTermId: 'term', requesterStudentId: 'tarek', completedByStudentId: 'adam', status: 'COMPLETED', sourceTemplateId: 'g24', desiredTemplateIds: desired, completedDesiredTemplateId: 'g10', submittedAt: '2026-11-01', completedAt: '2026-11-02', completionGroupSnapshot: { requesterFrom: group(24), requesterTo: group(10), completerFrom: group(10), completerTo: group(24) } };
  const records = [completed, ...['OPEN', 'WITHDRAWN', 'EXPIRED'].map(status => ({ ...completed, _id: status, status, completedByStudentId: null, completedAt: null, completionGroupSnapshot: null, completedDesiredTemplateId: null })), { ...completed, _id: 'other-term', academicTermId: 'other-term' }, { ...completed, _id: 'not-successful', requesterStudentId: 'someone', status: 'WITHDRAWN' }];
  const query = value => ({ select() { return this; }, sort() { return this; }, session() { return this; }, populate() { return this; }, lean: async () => value });
  const filters = [];
  t.mock.method(Student, 'findById', studentId => query({ _id: studentId, studentType: 'NORMAL' }));
  t.mock.method(AcademicTerm, 'findById', termId => query({ _id: termId, wholeScheduleSwapDeadline: new Date('2099-01-01') }));
  t.mock.method(Schedule, 'findOne', filter => query(schedules.find(s => matches(s, filter))));
  t.mock.method(StandardScheduleTemplate, 'findOne', filter => query(templates.find(g => matches(g, filter))));
  t.mock.method(StandardScheduleTemplate, 'find', filter => query(templates.filter(g => matches(g, filter))));
  t.mock.method(SwapRequest, 'find', filter => { filters.push(filter); return query(records.filter(r => matches(r, filter))); });
  // These view tests must never persist changes or establish a database connection.
  t.mock.method(SwapRequest, 'updateMany', () => { throw Error('Unexpected write'); });
  return { records, completed, filters, templates };
}
const eligible = studentId => listEligibleSwapRequests({ actor: 'normal_student', currentStudentId: studentId, termId: 'term' });
const history = studentId => listMySwapRequests({ actor: 'normal_student', currentStudentId: studentId, termId: 'term' });

for (const desired of [['g10', 'g30'], ['g10']]) {
  test(`eligible request exposes all ${desired.length} requested groups but no participant identities`, async t => {
    fixture(t, { desired });
    const result = await eligible('adam');
    assert.equal(result.requests.length, 1);
    const request = result.requests[0];
    assert.deepEqual(request.desiredGroups.map(g => g.studyGroupNumber), desired.map(id => Number(id.slice(1))));
    assert.equal(request.yourCurrentGroup.studyGroupNumber, 10);
    assert.equal(request.requesterCurrentGroup.studyGroupNumber, 24);
    assert.equal(request.requesterSchedule.courses[0].slots.length, 1);
    assert.deepEqual(Object.keys(request).sort(), ['desiredGroups', 'id', 'requesterCurrentGroup', 'requesterSchedule', 'status', 'submittedAt', 'yourCurrentGroup'].sort());
    assert.ok(!JSON.stringify(request).includes('tarek'));
  });
}
test('eligible filtering excludes self, nonmatching destinations, closed and foreign-term requests', async t => {
  fixture(t, { desired: ['g10'] });
  assert.equal((await eligible('tarek')).requests.length, 0);
  assert.equal((await eligible('outsider')).requests.length, 0);
  assert.equal((await eligible('casey')).requests.length, 1);
});
for (const options of [{ incompatible: true }, { requesterState: 'DRAFT' }]) {
  test(`eligibility still rejects ${JSON.stringify(options)}`, async t => {
    fixture(t, options);
    assert.deepEqual((await eligible('adam')).requests, []);
  });
}
test('requester and successful completer see the completed swap with their own direction', async t => {
  fixture(t);
  const requester = (await history('tarek')).requests.find(r => r.id === 'completed');
  const completer = (await history('adam')).requests.find(r => r.id === 'completed');
  assert.equal(requester.participantRole, 'REQUESTER');
  assert.equal(completer.participantRole, 'COMPLETER');
  assert.deepEqual([requester.sourceGroup.studyGroupNumber, requester.completedGroup.studyGroupNumber], [24, 10]);
  assert.deepEqual([completer.sourceGroup.studyGroupNumber, completer.completedGroup.studyGroupNumber], [10, 24]);
  for (const request of [requester, completer]) {
    assert.deepEqual(request.desiredGroups.map(g => g.studyGroupNumber), [10, 30]);
    assert.ok(!('requesterStudentId' in request));
    assert.ok(!('completedByStudentId' in request));
  }
});
test('history excludes uninvolved students and unsuccessful completion references', async t => {
  fixture(t);
  assert.deepEqual((await history('casey')).requests, []);
  assert.deepEqual((await history('adam')).requests.map(r => r.id), ['completed']);
});
test('history is scoped to the selected term for both participation branches', async t => {
  fixture(t);
  for (const student of ['tarek', 'adam']) {
    assert.ok((await history(student)).requests.every(r => r.id !== 'other-term'));
    const other = await listMySwapRequests({ actor: 'normal_student', currentStudentId: student, termId: 'other-term' });
    assert.deepEqual(other.requests.map(r => r.id), ['other-term']);
  }
});
test('open, withdrawn and expired own requests retain original destination options', async t => {
  fixture(t);
  const requests = (await history('tarek')).requests;
  for (const status of ['OPEN', 'WITHDRAWN', 'EXPIRED']) {
    const request = requests.find(r => r.status === status);
    assert.equal(request.participantRole, 'REQUESTER');
    assert.equal(request.sourceGroup.studyGroupNumber, 24);
    assert.deepEqual(request.desiredGroups.map(g => g.studyGroupNumber), [10, 30]);
    assert.equal(request.completedGroup, null);
  }
});
test('snapshots protect both participants movement and chosen option after template edits', async t => {
  fixture(t, { mutatedTemplates: true });
  for (const student of ['tarek', 'adam']) {
    const request = (await history(student)).requests.find(r => r.id === 'completed');
    assert.deepEqual([request.sourceGroup.studyGroupNumber, request.completedGroup.studyGroupNumber], student === 'tarek' ? [24, 10] : [10, 24]);
    assert.equal(request.desiredGroups[0].studyGroupNumber, 10);
    // No legacy snapshot exists for the unchosen option: retain its ID and resolve current metadata.
    assert.equal(request.desiredGroups[1].templateId, 'g30');
    assert.equal(request.desiredGroups[1].studyGroupNumber, 130);
  }
});
test('completed history without a legacy snapshot has participant-relative fallback', async t => {
  const state = fixture(t); state.completed.completionGroupSnapshot = null;
  const request = (await history('adam')).requests[0];
  assert.deepEqual([request.sourceGroup.studyGroupNumber, request.completedGroup.studyGroupNumber], [10, 24]);
});
test('deleted destination templates do not erase original option IDs or completed movement', async t => {
  const state = fixture(t); state.templates.splice(0, state.templates.length);
  const request = (await history('adam')).requests[0];
  assert.deepEqual([request.sourceGroup.studyGroupNumber, request.completedGroup.studyGroupNumber], [10, 24]);
  assert.deepEqual(request.desiredGroups, [{templateId:'g10',...group(10)}, {templateId:'g30',studyGroupNumber:null}]);
});
