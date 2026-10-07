import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createApp } from '../src/app.js';
import { createCourseOfferingsService } from '../src/services/courseOfferingsService.js';
import { CourseOffering } from '../src/models/CourseOffering.js';
import { AcademicTerm } from '../src/models/AcademicTerm.js';
import { Course } from '../src/models/Course.js';
import { Instructor } from '../src/models/Instructor.js';
import { Schedule } from '../src/models/Schedule.js';
import { StandardScheduleTemplate } from '../src/models/StandardScheduleTemplate.js';
import { SlotChangeRequest } from '../src/models/SlotChangeRequest.js';
import { CalendarIntegration } from '../src/models/CalendarIntegration.js';
import { StudentSchedulingPreference } from '../src/models/StudentSchedulingPreferences.js';
import { GraduationPlan } from '../src/models/graduationPlan.js';
import { Notification } from '../src/models/Notification.js';
import { deleteOffering, deleteSlot, getOffering } from '../../client/src/api/courseOfferingsApi.js';

const ids = { offering: '400000000000000000000001', other: '400000000000000000000002',
  slot: '500000000000000000000001', slot2: '500000000000000000000002', slot3: '500000000000000000000003',
  course: '100000000000000000000001', term: '200000000000000000000001', term2: '200000000000000000000002',
  instructor: '300000000000000000000001', missing: '900000000000000000000001' };
const initial = () => ({ _id: ids.offering, courseId: ids.course, academicTermId: ids.term,
  isPublished: true, eligibleGroups: [{ major: 'MET', semester: 1 }],
  createdAt: new Date('2026-10-04T12:00:00Z'), updatedAt: new Date('2026-10-04T12:00:00Z'),
  slots: ['LECTURE', 'TUTORIAL', 'LAB'].map((type, i) => ({ _id: [ids.slot, ids.slot2, ids.slot3][i],
    type, groupNumber: i + 1, instructorIds: [ids.instructor], day: i + 1, startTime: '09:00', endTime: '11:00',
    room: 'C1', maximumCapacity: 30, assignedStudentCount: 0 })) });
const protections = [(req, res, next) => {
  // Test-only stand-ins; production never accepts identity headers.
  const fail = (status, code) => res.status(status).json({ error: { code, message: 'Denied.' } });
  if (!req.headers['x-test-actor']) return fail(401, 'UNAUTHENTICATED');
  if (req.headers['x-test-actor'] !== 'administrator') return fail(403, 'FORBIDDEN');
  if (req.headers['x-csrf-token'] !== 'test-token') return fail(403, 'CSRF_INVALID');
  if (req.headers.origin !== 'http://test.local') return fail(403, 'ORIGIN_FORBIDDEN');
  next();
}];
const query = (value) => ({ select: () => query(value), lean: async () => structuredClone(value) });
// Evaluates the actual repository's filters against canonical-shaped fixtures.
function values(value, parts) {
  if (!parts.length) return Array.isArray(value) ? value : [value];
  if (Array.isArray(value)) return value.flatMap((item) => values(item, parts));
  return values(value?.[parts[0]], parts.slice(1));
}
function matches(record, filter) {
  return Object.entries(filter).every(([key, expected]) => {
    if (key === '$or') return expected.some((item) => matches(record, item));
    if (expected?.$elemMatch) return (record[key] ?? []).some((item) => matches(item, expected.$elemMatch));
    return values(record, key.split('.')).some((value) => String(value) === String(expected));
  });
}
async function fixture(t, options = {}) {
  let documents = structuredClone(options.documents ?? [initial()]);
  const records = options.records ?? {};
  const beforeRecords = structuredClone(records);
  let writes = 0; let attempted = 0; const checks = [];
  t.mock.method(AcademicTerm, 'findById', (value) => query([ids.term, ids.term2].includes(value) ? { _id: value, academicYear: '2026/2027', season: 'WINTER' } : null));
  t.mock.method(CourseOffering, 'findOne', (filter) => query(documents.find((item) => matches(item, filter)) ?? null));
  t.mock.method(Course, 'find', () => query([{ _id: ids.course, courseCode: 'CSEN 102', name: 'Computer Science' }]));
  t.mock.method(Instructor, 'find', () => query([{ _id: ids.instructor, fullName: 'Instructor' }]));
  for (const [model, key] of [[Schedule, 'schedules'], [StandardScheduleTemplate, 'templates'], [SlotChangeRequest, 'requests'],
    [CalendarIntegration, 'calendars'], [StudentSchedulingPreference, 'preferences'], [GraduationPlan, 'plans']]) {
    t.mock.method(model, 'exists', async (filter) => {
      checks.push({ key, filter });
      if (options.referenceError) throw new Error('private connection details');
      return records[key]?.find((item) => matches(item, filter)) ? { _id: ids.missing } : null;
    });
  }
  t.mock.method(Notification, 'exists', () => assert.fail('Generic notification IDs must not be guessed.'));
  function persist(filter, slotId) {
    attempted++;
    assert.deepEqual(Object.keys(filter).sort(), ['_id', 'courseId', 'academicTermId', 'slots', 'eligibleGroups', 'isPublished', 'updatedAt'].sort());
    if (options.concurrent) options.concurrent(documents);
    if (options.writeError) throw new Error('private database details');
    const index = documents.findIndex((item) => item._id === filter._id);
    if (index < 0) return query(null);
    for (const key of Object.keys(filter)) if (!assertDeepEqual(documents[index][key], filter[key])) return query(null);
    const previous = structuredClone(documents[index]);
    if (slotId) {
      documents[index].slots = documents[index].slots.filter((item) => item._id !== slotId);
      documents[index].updatedAt = new Date('2026-10-07T12:00:00Z');
    } else documents.splice(index, 1);
    writes++;
    return query(slotId ? documents[index] : previous);
  }
  t.mock.method(CourseOffering, 'findOneAndDelete', (filter) => persist(filter));
  t.mock.method(CourseOffering, 'findOneAndUpdate', (filter, update, opts) => {
    assert.deepEqual(update, { $pull: { slots: { _id: ids.slot } } });
    assert.deepEqual(opts, { new: true, runValidators: true });
    return persist(filter, update.$pull.slots._id);
  });
  const server = createApp({ protections: options.unprotected ? undefined : protections,
    readProtections: [(req, res, next) => req.headers['x-test-actor'] === 'administrator'
      ? next() : res.status(401).json({ error: { code: 'UNAUTHENTICATED', message: 'Denied.' } })] }).listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(async () => { await new Promise((resolve) => server.close(resolve)); assert.deepEqual(records, beforeRecords); });
  const url = `http://127.0.0.1:${server.address().port}/api/course-offerings`;
  const remove = async ({ slotId, offeringId = ids.offering, termId = ids.term, query: suffix = '', body, headers = {} } = {}) => {
    const response = await fetch(`${url}/${offeringId}${slotId ? `/slots/${slotId}` : ''}${termId === null ? '' : `?termId=${termId}${suffix}`}`, {
      method: 'DELETE', headers: { 'x-test-actor': 'administrator', 'X-CSRF-Token': 'test-token', Origin: 'http://test.local',
        ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}), ...headers },
      ...(body !== undefined ? { body: typeof body === 'string' ? body : JSON.stringify(body) } : {}),
    });
    const text = await response.text();
    return { status: response.status, text, body: text ? JSON.parse(text) : undefined };
  };
  return { remove, url, checks, get documents() { return documents; }, get writes() { return writes; }, get attempted() { return attempted; } };
}
function assertDeepEqual(left, right) { try { assert.deepEqual(left, right); return true; } catch { return false; } }
async function blocked(t, options, slotId, code = slotId ? 'SLOT_IN_USE' : 'OFFERING_IN_USE') {
  const f = await fixture(t, options); const before = structuredClone(f.documents);
  const result = await f.remove({ slotId });
  assert.equal(result.status, 409); assert.equal(result.body.error.code, code);
  assert.deepEqual(Object.keys(result.body), ['error']); assert.equal(f.writes, 0); assert.equal(f.attempted, 0);
  assert.deepEqual(f.documents, before);
}
for (const isPublished of [true, false]) test(`eligible ${isPublished ? 'published' : 'unpublished'} offering hard delete returns empty 204`, async (t) => {
  const doc = initial(); doc.isPublished = isPublished; doc.slots[0].maximumCapacity = 0;
  const f = await fixture(t, { documents: [doc, { ...initial(), _id: ids.other }] });
  const result = await f.remove(); assert.equal(result.status, 204); assert.equal(result.text, '');
  assert.equal(f.writes, 1); assert.deepEqual(f.documents, [{ ...initial(), _id: ids.other }]);
});
test('eligible slot deletion preserves all unrelated slots, identity and publication', async (t) => {
  const f = await fixture(t); const before = structuredClone(f.documents[0]);
  const result = await f.remove({ slotId: ids.slot }); assert.equal(result.status, 204); assert.equal(result.text, '');
  assert.deepEqual(f.documents[0].slots, before.slots.slice(1));
  for (const key of ['_id', 'courseId', 'academicTermId', 'isPublished', 'eligibleGroups', 'createdAt']) assert.deepEqual(f.documents[0][key], before[key]);
  await new CourseOffering(f.documents[0]).validate(); assert.equal(f.writes, 1);
});
for (const [name, input, status, code] of [
  ['offering ID', { offeringId: 'bad' }, 400, 'VALIDATION_ERROR'], ['slot ID', { slotId: 'bad' }, 400, 'VALIDATION_ERROR'],
  ['term ID', { termId: 'bad' }, 400, 'VALIDATION_ERROR'], ['missing termId', { termId: null }, 400, 'VALIDATION_ERROR'],
  ['missing offering', { offeringId: ids.missing }, 404, 'COURSE_OFFERING_NOT_FOUND'],
  ['missing slot', { slotId: ids.missing }, 404, 'SLOT_NOT_FOUND'],
  ['wrong term', { termId: ids.term2 }, 404, 'COURSE_OFFERING_NOT_FOUND'],
  ['missing term', { termId: ids.missing }, 404, 'ACADEMIC_TERM_NOT_FOUND'],
  ['extra query', { query: '&force=true' }, 400, 'VALIDATION_ERROR'],
  ['assigned browser count', { body: { assignedStudentCount: 0 } }, 400, 'VALIDATION_ERROR'],
  ['remaining browser count', { body: { remainingCapacity: 30 } }, 400, 'VALIDATION_ERROR'],
  ['malformed JSON', { body: '{' }, 400, 'VALIDATION_ERROR'],
]) test(`rejects ${name} without writes`, async (t) => {
  const f = await fixture(t); const before = structuredClone(f.documents); const result = await f.remove(input);
  assert.equal(result.status, status); assert.equal(result.body.error.code, code); assert.equal(f.writes, 0); assert.deepEqual(f.documents, before);
});
for (const slotId of [undefined, ids.slot]) test(`assigned students block ${slotId ? 'slot' : 'offering'}`, async (t) => {
  const doc = initial(); doc.slots[0].assignedStudentCount = 1; await blocked(t, { documents: [doc] }, slotId);
});
test('assignments on another slot block entire offering deletion', async (t) => {
  const doc = initial(); doc.slots[2].assignedStudentCount = 1; await blocked(t, { documents: [doc] });
});
test('final slot cannot be deleted', async (t) => {
  const doc = initial(); doc.slots = doc.slots.slice(0, 1); await blocked(t, { documents: [doc] }, ids.slot, 'FINAL_SLOT_REQUIRED');
});
for (const state of ['DRAFT', 'READY_FOR_STUDENT_REVIEW', 'PROCESSED']) for (const slotId of [undefined, ids.slot]) test(`${state} schedule blocks ${slotId ? 'slot' : 'offering'}`, async (t) => {
  await blocked(t, { records: { schedules: [{ state, courseAssignments: [{ courseOfferingId: ids.offering, assignedSlotIds: [ids.slot] }] }] } }, slotId);
});
for (const publicationStatus of ['DRAFT', 'PUBLISHED']) for (const slotId of [undefined, ids.slot]) test(`${publicationStatus} template blocks ${slotId ? 'slot' : 'offering'}`, async (t) => {
  await blocked(t, { records: { templates: [{ publicationStatus, courseAssignments: [{ courseOfferingId: ids.offering, assignedSlotIds: [ids.slot] }] }] } }, slotId);
});
for (const status of ['PENDING', 'APPROVED', 'REJECTED', 'WITHDRAWN']) for (const field of ['currentSlotId', 'replacementSlotId']) test(`${status} request ${field} blocks target`, async (t) => {
  await blocked(t, { records: { requests: [{ courseOfferingId: ids.offering, status, [field]: ids.slot }] } }, ids.slot);
});
test('resolved slot request also blocks offering deletion', async (t) => {
  await blocked(t, { records: { requests: [{ courseOfferingId: ids.offering, currentSlotId: ids.slot2, status: 'REJECTED' }] } });
});
for (const connectionStatus of ['CONNECTED', 'DISCONNECTED', 'REAUTH_REQUIRED']) for (const slotId of [undefined, ids.slot]) test(`${connectionStatus} calendar mapping blocks ${slotId ? 'slot' : 'offering'}`, async (t) => {
  await blocked(t, { records: { calendars: [{ connectionStatus, eventMappings: [{ courseOfferingId: ids.offering, slotId: ids.slot }] }] } }, slotId);
});
for (const slotId of [undefined, ids.slot]) test(`stored preference blocks ${slotId ? 'last member of preferred group' : 'offering'}`, async (t) => {
  await blocked(t, { records: { preferences: [{ preferredGroups: [{ courseOfferingId: ids.offering, groupNumber: 1 }] }] } }, slotId);
});
test('another slot representing the preferred group permits deletion', async (t) => {
  const doc = initial(); doc.slots[1].groupNumber = 1;
  const f = await fixture(t, { documents: [doc], records: { preferences: [{ preferredGroups: [{ courseOfferingId: ids.offering, groupNumber: 1 }] }] } });
  assert.equal((await f.remove({ slotId: ids.slot })).status, 204);
  assert.equal(f.checks.some((check) => check.key === 'preferences'), false);
});
for (const status of ['DRAFT', 'SUBMITTED', 'ACCEPTED']) test(`${status} graduation plan exact course/term blocks offering`, async (t) => {
  await blocked(t, { records: { plans: [{ status, courseAssignments: [{ courseId: ids.course, targetAcademicTermId: ids.term, fulfillmentType: 'COURSE' }] }] } });
});
test('graduation plan does not identify an individual slot', async (t) => {
  const f = await fixture(t, { records: { plans: [{ courseAssignments: [{ courseId: ids.course, targetAcademicTermId: ids.term, fulfillmentType: 'COURSE' }] }] } });
  assert.equal((await f.remove({ slotId: ids.slot })).status, 204); assert.equal(f.checks.some((check) => check.key === 'plans'), false);
});
test('unrelated offering references and nonmatching course/term plans do not block', async (t) => {
  const assignment = { courseOfferingId: ids.other, assignedSlotIds: [ids.slot] };
  const f = await fixture(t, { records: { schedules: [{ courseAssignments: [assignment] }], templates: [{ courseAssignments: [assignment] }],
    requests: [{ courseOfferingId: ids.other, currentSlotId: ids.slot }], calendars: [{ eventMappings: [{ courseOfferingId: ids.other, slotId: ids.slot }] }],
    preferences: [{ preferredGroups: [{ courseOfferingId: ids.other, groupNumber: 1 }] }],
    plans: [{ courseAssignments: [{ courseId: ids.course, targetAcademicTermId: ids.term2, fulfillmentType: 'COURSE' }] }] } });
  assert.equal((await f.remove()).status, 204);
});
test('references and assignments to other slots do not block target slot', async (t) => {
  const doc = initial(); doc.slots[1].assignedStudentCount = 1;
  const assignment = { courseOfferingId: ids.offering, assignedSlotIds: [ids.slot2] };
  const f = await fixture(t, { documents: [doc], records: { schedules: [{ courseAssignments: [assignment] }], templates: [{ courseAssignments: [assignment] }],
    requests: [{ courseOfferingId: ids.offering, currentSlotId: ids.slot2, replacementSlotId: ids.slot3 }],
    calendars: [{ eventMappings: [{ courseOfferingId: ids.offering, slotId: ids.slot2 }] }],
    preferences: [{ preferredGroups: [{ courseOfferingId: ids.offering, groupNumber: 2 }] }] } });
  assert.equal((await f.remove({ slotId: ids.slot })).status, 204);
});
test('elemMatch never combines references from different assignments or event mappings', async (t) => {
  const assignment = [{ courseOfferingId: ids.offering, assignedSlotIds: [ids.slot2] }, { courseOfferingId: ids.other, assignedSlotIds: [ids.slot] }];
  const f = await fixture(t, { records: { schedules: [{ courseAssignments: assignment }], templates: [{ courseAssignments: assignment }],
    calendars: [{ eventMappings: [{ courseOfferingId: ids.offering, slotId: ids.slot2 }, { courseOfferingId: ids.other, slotId: ids.slot }] }] } });
  assert.equal((await f.remove({ slotId: ids.slot })).status, 204);
});
test('generic notifications and catalogue/history records are preserved without guessed dependencies', async (t) => {
  const f = await fixture(t, { records: { notifications: [{ relatedEntityId: ids.offering, relatedEntityType: null }],
    academic: [{ courseId: ids.course, academicTermId: ids.term }], history: [{ scheduleId: ids.missing, scheduleVersion: 1 }],
    finances: [{ extraHoursRequestId: ids.missing }], extraHours: [{ requestedCourses: [{ courseId: ids.course }], academicTermId: ids.term }] } });
  assert.equal((await f.remove()).status, 204);
});
for (const slotId of [undefined, ids.slot]) for (const change of ['count', 'publication', 'slots', 'groups']) test(`concurrent ${change} blocks stale ${slotId ? 'slot' : 'offering'} delete`, async (t) => {
  const f = await fixture(t, { concurrent: (documents) => {
    const doc = documents[0];
    if (change === 'count') doc.slots[0].assignedStudentCount = 1;
    if (change === 'publication') doc.isPublished = false;
    if (change === 'slots') doc.slots.pop();
    if (change === 'groups') doc.eligibleGroups[0].semester = 2;
  } });
  const result = await f.remove({ slotId }); assert.equal(result.status, 409); assert.equal(result.body.error.code, 'STALE_OFFERING'); assert.equal(f.writes, 0);
  assert.ok(f.documents[0]); assert.ok(f.documents[0].slots.some((slot) => slot._id === ids.slot));
});
for (const slotId of [undefined, ids.slot]) test(`security and fail-closed ${slotId ? 'slot' : 'offering'} deletion`, async (t) => {
  const f = await fixture(t);
  for (const [headers, status, code] of [[{ 'x-test-actor': '' }, 401, 'UNAUTHENTICATED'], [{ 'x-test-actor': 'advisor' }, 403, 'FORBIDDEN'],
    [{ 'X-CSRF-Token': '' }, 403, 'CSRF_INVALID'], [{ Origin: 'http://bad.local' }, 403, 'ORIGIN_FORBIDDEN']]) {
    const result = await f.remove({ slotId, headers }); assert.equal(result.status, status); assert.equal(result.body.error.code, code);
  }
  assert.equal(f.writes, 0);
});
test('missing shared protections reject both DELETE paths', async (t) => {
  const f = await fixture(t, { unprotected: true });
  for (const slotId of [undefined, ids.slot]) { const result = await f.remove({ slotId }); assert.equal(result.status, 503); assert.equal(result.body.error.code, 'AUTH_INTEGRATION_REQUIRED'); }
  assert.equal(f.writes, 0);
});
for (const key of ['referenceError', 'writeError']) test(`${key} is sanitized and performs no deletion`, async (t) => {
  const f = await fixture(t, { [key]: true }); const before = structuredClone(f.documents); const result = await f.remove();
  assert.equal(result.status, 500); assert.equal(result.body.error.code, 'INTERNAL_ERROR'); assert.ok(!result.text.includes('private')); assert.deepEqual(f.documents, before);
});
test('resource DELETEs return undefined and independent GET reflects slot/offering removal', async (t) => {
  const f = await fixture(t); const native = globalThis.fetch;
  t.mock.method(globalThis, 'fetch', (path, options) => native(new URL(path, f.url), { ...options,
    headers: { ...options.headers, 'x-test-actor': 'administrator', Origin: 'http://test.local' } }));
  assert.equal(await deleteSlot(ids.offering, ids.slot, ids.term, { csrfToken: 'test-token' }), undefined);
  assert.deepEqual((await getOffering(ids.offering, ids.term, { csrfToken: 'test-token' })).data.slots.map((slot) => slot._id), [ids.slot2, ids.slot3]);
  assert.equal(await deleteOffering(ids.offering, ids.term, { csrfToken: 'test-token' }), undefined);
  await assert.rejects(getOffering(ids.offering, ids.term, { csrfToken: 'test-token' }), (error) => error.status === 404);
});
test('simultaneous deletes use the existing service queue: second observes absence', async () => {
  let doc = initial(); let active = 0; let maximum = 0;
  const service = createCourseOfferingsService({ term: async () => ({ _id: ids.term }), offering: async () => structuredClone(doc),
    deletionReferences: async () => [], remove: async () => { active++; maximum = Math.max(maximum, active); await Promise.resolve(); doc = null; active--; return initial(); } });
  const results = await Promise.allSettled([service.deleteOffering({ offeringId: ids.offering, termId: ids.term }), service.deleteOffering({ offeringId: ids.offering, termId: ids.term })]);
  assert.equal(results[0].status, 'fulfilled'); assert.equal(results[1].reason.status, 404); assert.equal(maximum, 1);
});
