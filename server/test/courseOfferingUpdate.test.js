import { test } from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createApp } from '../src/app.js';
import { CourseOffering } from '../src/models/CourseOffering.js';
import { createCourseOfferingsService } from '../src/services/courseOfferingsService.js';
import { getOffering, updateOffering, updateSlot } from '../../client/src/api/courseOfferingsApi.js';
const ids = { offering: '400000000000000000000001', other: '400000000000000000000002', slot: '500000000000000000000001',
  course: '100000000000000000000001', term: '200000000000000000000001', term2: '200000000000000000000002',
  instructor: '300000000000000000000001', instructor2: '300000000000000000000002', missing: '900000000000000000000001' };
const initial = () => ({ _id: ids.offering, courseId: ids.course, academicTermId: ids.term,
  eligibleGroups: [{ major: 'MET', semester: 1 }], isPublished: false,
  createdAt: new Date('2026-10-04T12:00:00Z'), updatedAt: new Date('2026-10-04T12:00:00Z'),
  slots: ['LECTURE', 'TUTORIAL', 'LAB'].map((type, i) => ({ _id: `50000000000000000000000${i + 1}`, type, groupNumber: i + 1,
    instructorIds: [ids.instructor], day: i + 1, startTime: '09:00', endTime: '11:00', room: 'C1', maximumCapacity: 30, assignedStudentCount: i === 0 ? 7 : 0 })) });
// Only injected test fixtures interpret headers as identity and enforce test tokens/origins.
const protections = [(req, res, next) => {
  if (!req.headers['x-test-actor']) return res.status(401).json({ error: { code: 'UNAUTHENTICATED', message: 'Authentication required.' } });
  if (req.headers['x-test-actor'] !== 'administrator') return res.status(403).json({ error: { code: 'FORBIDDEN', message: 'Administrator required.' } });
  if (req.headers['x-csrf-token'] !== 'test-token') return res.status(403).json({ error: { code: 'CSRF_INVALID', message: 'Invalid CSRF token.' } });
  if (req.headers.origin !== 'http://test.local') return res.status(403).json({ error: { code: 'ORIGIN_FORBIDDEN', message: 'Origin forbidden.' } });
  next();
}];
async function fixture(t, options = {}) {
  const documents = options.documents ?? [initial()];
  const store = { documents, writes: 0,
    term: async (value) => [ids.term, ids.term2].includes(value) ? { _id: value, academicYear: '2026/2027', season: 'WINTER' } : null,
    courseExists: async (value) => String(value) === ids.course,
    offering: async (value, term) => structuredClone(documents.find((d) => d._id === value && d.academicTermId === term) ?? null),
    offerings: async (value) => structuredClone(documents.filter((d) => d.academicTermId === value)),
    instructors: async (values) => values.filter((value) => [ids.instructor, ids.instructor2].includes(value)).map((_id) => ({ _id })),
    courses: async () => [{ _id: ids.course, courseCode: 'CSEN 102', name: 'Computer Science' }],
    instructorDetails: async (values) => values.map((_id) => ({ _id, fullName: 'Instructor' })),
    publicationReferences: async () => ({ referencedSchedule: false, publishedTemplate: false, ...options.references }),
    slotReferences: async () => !!options.slotReferenced,
    assignedSchedulesForSlot: async () => [],
    async update(previous, patch, slotId) {
      if (options.error) throw options.error;
      const index = documents.findIndex((d) => d._id === previous._id);
      if (options.stale || JSON.stringify(documents[index]) !== JSON.stringify(previous)) return null;
      const merged = structuredClone(previous);
      if (slotId) Object.assign(merged.slots.find((s) => s._id === slotId), patch); else Object.assign(merged, patch);
      await new CourseOffering(merged).validate();
      merged.updatedAt = new Date('2026-10-06T12:00:00Z');
      documents[index] = merged; this.writes++; return structuredClone(merged);
    },
  };
  if (options.configure) options.configure(store);
  const server = createApp({ service: createCourseOfferingsService(store), protections: options.unprotected ? undefined : protections, readProtections: options.readProtections }).listen(0, '127.0.0.1');
  await once(server, 'listening');t.after(() => new Promise((resolve) => server.close(resolve)));
  const url = `http://127.0.0.1:${server.address().port}/api/course-offerings`;
  const patch = async (body, { slotId, offeringId = ids.offering, termId = ids.term, query = '', headers = {} } = {}) => {
    const response = await fetch(`${url}/${offeringId}${slotId ? `/slots/${slotId}` : ''}?termId=${termId}${query}`, {
      method: 'PATCH', headers: { 'Content-Type': 'application/json', 'x-test-actor': 'administrator', 'X-CSRF-Token': 'test-token', Origin: 'http://test.local', ...headers },
      body: typeof body === 'string' ? body : JSON.stringify(body),
    });
    return { status: response.status, body: await response.json() };
  };
  return { store, patch, url };
}
test('offering partial update preserves IDs, slots, omitted publication, and all readable details', async (t) => {
  const { store, patch } = await fixture(t);const before = structuredClone(store.documents[0]);
  const result = await patch({ eligibleGroups: [{ major: 'DMET', semester: 5 }] });
  assert.equal(result.status, 200);assert.deepEqual(Object.keys(result.body), ['data']);
  const value = result.body.data;
  assert.equal(value.courseId, before.courseId);assert.equal(value.academicTermId, before.academicTermId);
  assert.equal(value.isPublished, false);assert.equal(value.course.courseCode, 'CSEN 102');assert.equal(value.academicTerm.season, 'WINTER');
  assert.deepEqual(value.eligibleGroups, [{ major: 'DMET', semester: 5 }]);
  assert.deepEqual(store.documents[0].slots, before.slots);assert.equal(value.slots[0].remainingCapacity, 23);assert.equal(store.writes, 1);
});
test('publication can be enabled and same-state PATCH preserves groups', async (t) => {
  const { patch, store } = await fixture(t);
  for (const value of [true, true]) assert.equal((await patch({ isPublished: value })).status, 200);
  assert.deepEqual(store.documents[0].eligibleGroups, initial().eligibleGroups);
});
for (const type of ['LECTURE', 'TUTORIAL', 'LAB']) test(`${type} slot partial update preserves other slots, IDs, counts and computes capacity`, async (t) => {
  const { patch, store } = await fixture(t);const before = structuredClone(store.documents[0]);const i = before.slots.findIndex((s) => s.type === type);
  const result = await patch({ maximumCapacity: 40, room: 'C2' }, { slotId: before.slots[i]._id });
  assert.equal(result.status, 200);const slot = result.body.data.slots[i];assert.equal(slot.remainingCapacity, 40 - before.slots[i].assignedStudentCount);
  assert.equal(slot.assignedStudentCount, before.slots[i].assignedStudentCount);assert.equal(slot._id, before.slots[i]._id);
  assert.equal('remainingCapacity' in store.documents[0].slots[i], false);
  before.slots.forEach((s, j) => { if (j !== i) assert.deepEqual(store.documents[0].slots[j], s); });
});
test('all permitted slot properties can update together with valid instructors', async (t) => {
  const { patch } = await fixture(t);const changes = { type: 'LECTURE', groupNumber: 8, instructorIds: [ids.instructor2], day: 7,
    startTime: '12:00', endTime: '14:00', room: 'D1', maximumCapacity: 50 };
  const result = await patch(changes, { slotId: '500000000000000000000002' });assert.equal(result.status, 200);
  for (const [key, value] of Object.entries(changes)) assert.deepEqual(result.body.data.slots[1][key], value);
});
const invalidOffering = [{}, { courseId: ids.course }, { academicTermId: ids.term }, { termId: ids.term }, { slots: [] },
  { assignedStudentCount: 0 }, { remainingCapacity: 30 }, { isPublished: 'true' }, { eligibleGroups: [] }, { eligibleGroups: [{ major: '', semester: 1 }] }];
for (const [i, input] of invalidOffering.entries()) test(`invalid offering body ${i} rejected without writes`, async (t) => {
  const { patch, store } = await fixture(t);const before = structuredClone(store.documents);const result = await patch(input);
  assert.equal(result.status, 400);assert.equal(result.body.error.code, 'VALIDATION_ERROR');assert.equal(store.writes, 0);assert.deepEqual(store.documents, before);
});
const invalidSlot = [{}, { assignedStudentCount: 0 }, { remainingCapacity: 999 }, { _id: ids.slot }, { type: 'OTHER' }, { groupNumber: 0 },
  { day: 8 }, { instructorIds: [] }, { instructorIds: ['bad'] }, { instructorIds: [ids.instructor, ids.instructor] }, { maximumCapacity: -1 },
  { maximumCapacity: 7.5 }, { room: ' ' }, { startTime: '12:00' }, { endTime: '09:00' }, { startTime: '9:00' }];
for (const [i, input] of invalidSlot.entries()) test(`invalid slot body ${i} rejected without writes`, async (t) => {
  const { patch, store } = await fixture(t);const before = structuredClone(store.documents);const result = await patch(input, { slotId: ids.slot });
  assert.equal(result.status, 400);assert.equal(result.body.error.code, 'VALIDATION_ERROR');assert.equal(store.writes, 0);assert.deepEqual(store.documents, before);
});
for (const [name, options, code, status] of [
  ['invalid offering', { offeringId: 'bad' }, 'VALIDATION_ERROR', 400], ['invalid slot', { slotId: 'bad' }, 'VALIDATION_ERROR', 400],
  ['missing offering', { offeringId: ids.missing }, 'COURSE_OFFERING_NOT_FOUND', 404], ['missing slot', { slotId: ids.missing }, 'SLOT_NOT_FOUND', 404],
  ['missing term', { termId: ids.missing }, 'ACADEMIC_TERM_NOT_FOUND', 404], ['wrong term', { termId: ids.term2 }, 'COURSE_OFFERING_NOT_FOUND', 404],
  ['malformed term', { termId: 'bad' }, 'VALIDATION_ERROR', 400], ['unsupported query', { query: '&unknown=1' }, 'VALIDATION_ERROR', 400],
]) test(name, async (t) => {
  const { patch, store } = await fixture(t);const result = await patch(options.slotId ? { room: 'C2' } : { isPublished: true }, options);
  assert.equal(result.status, status);assert.equal(result.body.error.code, code);assert.equal(store.writes, 0);
});
test('capacity cannot drop below count; equal capacity succeeds', async (t) => {
  const { patch, store } = await fixture(t);
  const result = await patch({ maximumCapacity: 6 }, { slotId: ids.slot });assert.equal(result.status, 409);assert.equal(result.body.error.code, 'CAPACITY_CONFLICT');assert.equal(store.writes, 0);
  const equal = await patch({ maximumCapacity: 7 }, { slotId: ids.slot });assert.equal(equal.status, 200);assert.equal(equal.body.data.slots[0].remainingCapacity, 0);
});
test('self excluded but another slot in same offering conflicts', async (t) => {
  const { patch, store } = await fixture(t);assert.equal((await patch({ maximumCapacity: 31 }, { slotId: ids.slot })).status, 200);
  const result = await patch({ day: 2 }, { slotId: ids.slot });assert.equal(result.status, 409);assert.equal(result.body.error.code, 'ROOM_CONFLICT');assert.equal(store.writes, 1);
});
for (const kind of ['room', 'instructor']) test(`${kind} conflict with another unpublished offering`, async (t) => {
  const other = initial();other._id = ids.other;other.slots = [{ ...other.slots[0], _id: ids.missing, room: 'D1', instructorIds: [ids.instructor2] }];
  const { patch, store } = await fixture(t, { documents: [initial(), other] });
  const result = await patch(kind === 'room' ? { room: 'D1' } : { instructorIds: [ids.instructor2] }, { slotId: ids.slot });
  assert.equal(result.status, 409);assert.equal(result.body.error.code, `${kind.toUpperCase()}_CONFLICT`);assert.equal(store.writes, 0);
});
test('adjacent times and other terms do not conflict', async (t) => {
  const other = initial();other._id = ids.other;other.academicTermId = ids.term2;
  const { patch } = await fixture(t, { documents: [initial(), other] });
  assert.equal((await patch({ day: 2, startTime: '11:00', endTime: '12:00' }, { slotId: ids.slot })).status, 200);
});
test('instructor must exist', async (t) => {
  const { patch, store } = await fixture(t);const result = await patch({ instructorIds: [ids.missing] }, { slotId: ids.slot });
  assert.equal(result.status, 404);assert.equal(result.body.error.code, 'INSTRUCTOR_NOT_FOUND');assert.equal(store.writes, 0);
});
test('missing catalogue course prevents mutation', async (t) => {
  const { patch, store } = await fixture(t, { configure: (store) => { store.courseExists = async () => false; } });
  assert.equal((await patch({ isPublished: true })).status, 404);assert.equal(store.writes, 0);
});
for (const reference of ['referencedSchedule', 'publishedTemplate']) test(`unpublish protects ${reference} with a conflict and no writes`, async (t) => {
  const doc = initial();doc.isPublished = true;
  const { patch, store } = await fixture(t, { documents: [doc], references: { [reference]: true } });
  const before = structuredClone(store.documents);
  const result = await patch({ isPublished: false, eligibleGroups: [{ major: 'DMET', semester: 2 }] });
  assert.equal(result.status, 409);assert.equal(result.body.error.code, 'OFFERING_IN_USE');
  assert.deepEqual(Object.keys(result.body), ['error']);assert.equal(store.writes, 0);assert.deepEqual(store.documents, before);
});
test('unpublish succeeds without schedule/template references', async (t) => {
  const doc = initial();doc.isPublished = true;const { patch } = await fixture(t, { documents: [doc] });
  const result = await patch({ isPublished: false });assert.equal(result.status, 200);assert.equal(result.body.data.isPublished, false);
});
test('assigned or referenced slots cannot change component type', async (t) => {
  for (const options of [{}, { slotReferenced: true }]) {
    const { patch, store } = await fixture(t, options);const slotId = options.slotReferenced ? '500000000000000000000002' : ids.slot;
    const result = await patch({ type: 'LAB' }, { slotId });assert.equal(result.status, 409);assert.equal(result.body.error.code, 'SLOT_IN_USE');assert.equal(store.writes, 0);
  }
});
for (const slot of [false, true]) test(`mutation protection ${slot ? 'slot' : 'offering'}`, async (t) => {
  const { patch, store } = await fixture(t);const body = slot ? { room: 'C2' } : { isPublished: true };const options = slot ? { slotId: ids.slot } : {};
  for (const [headers, status] of [[{ 'x-test-actor': '' }, 401], [{ 'x-test-actor': 'advisor' }, 403], [{ 'X-CSRF-Token': '' }, 403], [{ Origin: 'http://bad.local' }, 403]]) {
    assert.equal((await patch(body, { ...options, headers })).status, status);
  }
  assert.equal(store.writes, 0);
});
test('missing shared mutation protections fail closed', async (t) => {
  const { patch, store } = await fixture(t, { unprotected: true });
  assert.equal((await patch({ isPublished: true })).status, 503);assert.equal((await patch({ room: 'C2' }, { slotId: ids.slot })).status, 503);assert.equal(store.writes, 0);
});
test('stale snapshot prevents overwriting concurrent changes', async (t) => {
  const { patch, store } = await fixture(t, { stale: true });const result = await patch({ maximumCapacity: 40 }, { slotId: ids.slot });
  assert.equal(result.status, 409);assert.equal(result.body.error.code, 'STALE_OFFERING');assert.equal(store.writes, 0);
});
for (const [code, status] of [[11000, 409], [undefined, 500]]) test(`database error ${code ?? 'unexpected'} sanitized`, async (t) => {
  const { patch } = await fixture(t, { error: Object.assign(new Error('private connection details'), { code }) });
  const result = await patch({ isPublished: true });assert.equal(result.status, status);assert.equal(JSON.stringify(result.body).includes('private'), false);
});
test('malformed JSON rejected', async (t) => {
  const { patch, store } = await fixture(t);assert.equal((await patch('{')).status, 400);assert.equal(store.writes, 0);
});
test('Course Offerings resource API functions update through actual HTTP endpoints', async (t) => {
  const { url } = await fixture(t);const native = globalThis.fetch;
  t.mock.method(globalThis, 'fetch', (path, options) => native(new URL(path, url), { ...options,
    headers: { ...options.headers, 'x-test-actor': 'administrator', Origin: 'http://test.local' } }));
  assert.equal((await updateOffering(ids.offering, ids.term, { isPublished: true }, { csrfToken: 'test-token' })).data.isPublished, true);
  const response = await updateSlot(ids.offering, ids.slot, ids.term, { maximumCapacity: 50 }, { csrfToken: 'test-token' });
  assert.equal(response.data.slots[0].remainingCapacity, 43);
  await assert.rejects(updateSlot(ids.offering, ids.slot, ids.term, { maximumCapacity: 0 }, { csrfToken: 'test-token' }), (error) => error.status === 409);
});

test('canonical repository uses conditional snapshot and filtered single-slot updates with validators', async (t) => {
  const { Course } = await import('../src/models/Course.js');
  const { AcademicTerm } = await import('../src/models/AcademicTerm.js');
  const { Instructor } = await import('../src/models/Instructor.js');
  const { Schedule } = await import('../src/models/Schedule.js');
  const before = initial(); const saved = structuredClone(before);saved.slots[0].maximumCapacity = 40;
  const query = (value) => ({ select: () => ({ lean: async () => value }), lean: async () => value });
  t.mock.method(AcademicTerm, 'findById', () => query({ _id: ids.term, academicYear: '2026/2027', season: 'WINTER' }));
  t.mock.method(Course, 'exists', async () => ({ _id: ids.course }));
  t.mock.method(Course, 'find', () => query([{ _id: ids.course, courseCode: 'CSEN 102', name: 'Computer Science' }]));
  t.mock.method(Instructor, 'find', () => query([{ _id: ids.instructor, fullName: 'Instructor' }]));
  t.mock.method(CourseOffering, 'findOne', () => query(before));
  t.mock.method(CourseOffering, 'find', () => query([before]));
  t.mock.method(Schedule, 'find', (filter) => {
    assert.deepEqual(filter, { academicTermId: ids.term, courseAssignments: {
      $elemMatch: { courseOfferingId: ids.offering, assignedSlotIds: ids.slot },
    } });
    return query([]);
  });
  let writes = 0;
  t.mock.method(CourseOffering, 'findOneAndUpdate', (filter, update, options) => {
    writes++;
    assert.equal(filter._id, ids.offering);assert.equal(filter.academicTermId, ids.term);
    assert.deepEqual(filter.slots, before.slots);assert.deepEqual(filter.updatedAt, before.updatedAt);
    assert.deepEqual(update, { $set: { 'slots.$[target].maximumCapacity': 40 } });
    assert.deepEqual(options, { new: true, runValidators: true, arrayFilters: [{ 'target._id': ids.slot }] });
    return query(saved);
  });
  const result = await createCourseOfferingsService().updateSlot({ offeringId: ids.offering, termId: ids.term, slotId: ids.slot, patch: { maximumCapacity: 40 } });
  assert.equal(result.slots[0].remainingCapacity, 33);assert.equal(writes, 1);
});
test('concurrent timetable-changing updates share the existing create/update queue', async (t) => {
  const { patch, store } = await fixture(t);
  const results = await Promise.all([
    patch({ day: 7 }, { slotId: ids.slot }), patch({ day: 7 }, { slotId: '500000000000000000000002' }),
  ]);
  assert.deepEqual(results.map((value) => value.status).sort(), [200, 409]);assert.equal(store.writes, 1);
});
test('missing termId is rejected for both PATCH routes', async (t) => {
  const { url, store } = await fixture(t);
  for (const path of [`/${ids.offering}`, `/${ids.offering}/slots/${ids.slot}`]) {
    const response = await fetch(url + path, { method: 'PATCH', headers: { 'Content-Type': 'application/json',
      'x-test-actor': 'administrator', 'X-CSRF-Token': 'test-token', Origin: 'http://test.local' }, body: JSON.stringify({ room: 'C2' }) });
    assert.equal(response.status, 400);
  }
  assert.equal(store.writes, 0);
});

test('real canonical query validator accepts sufficient capacity and rejects capacity below server count without MongoDB', async () => {
  for (const [maximumCapacity, valid] of [[40, true], [7, true], [6, false]]) {
    const query = CourseOffering.findOneAndUpdate({ _id: ids.offering }, { $set: { 'slots.$[target].maximumCapacity': maximumCapacity } }, {
      runValidators: true, arrayFilters: [{ 'target._id': ids.slot }],
    });
    query.assignedStudentCount = 7;
    const validation = query.validate(query.getUpdate(), query.getOptions(), false);
    if (valid) await validation; else await assert.rejects(validation, { name: 'ValidationError' });
  }
});

for (const state of ['DRAFT', 'READY_FOR_STUDENT_REVIEW', 'PROCESSED']) test(`canonical repository blocks unpublishing a ${state} schedule reference`, async (t) => {
  const { Schedule } = await import('../src/models/Schedule.js');
  const { StandardScheduleTemplate } = await import('../src/models/StandardScheduleTemplate.js');
  const { Course } = await import('../src/models/Course.js');
  const { AcademicTerm } = await import('../src/models/AcademicTerm.js');
  const doc = initial();doc.isPublished = true;
  const schedule = { state, courseAssignments: [{ courseOfferingId: ids.offering }] };
  t.mock.method(AcademicTerm, 'findById', () => ({ select: () => ({ lean: async () => ({ _id: ids.term }) }) }));
  t.mock.method(CourseOffering, 'findOne', () => ({ lean: async () => doc }));
  t.mock.method(Course, 'exists', async () => ({ _id: ids.course }));
  let reads = 0;
  t.mock.method(Schedule, 'exists', async (filter) => {
    reads++;
    assert.deepEqual(filter, { 'courseAssignments.courseOfferingId': ids.offering });
    return schedule.courseAssignments.some((value) => value.courseOfferingId === filter['courseAssignments.courseOfferingId']) ? { _id: ids.missing } : null;
  });
  t.mock.method(StandardScheduleTemplate, 'exists', async (filter) => {
    assert.deepEqual(filter, { 'courseAssignments.courseOfferingId': ids.offering, publicationStatus: 'PUBLISHED' });
    return null;
  });
  t.mock.method(CourseOffering, 'findOneAndUpdate', () => assert.fail('A protected offering must not be written.'));
  await assert.rejects(createCourseOfferingsService().updateOffering({ offeringId: ids.offering, termId: ids.term, patch: { isPublished: false } }),
    (error) => error.status === 409 && error.code === 'OFFERING_IN_USE');
  assert.equal(reads, 1);
});

test('Course Offerings update responses agree with subsequent independent detail reloads', async (t) => {
  const readProtections = [(req, res, next) => req.headers['x-test-actor'] === 'administrator'
    ? next() : res.status(401).json({ error: { code: 'UNAUTHENTICATED', message: 'Authentication required.' } })];
  const { url, store } = await fixture(t, { readProtections });
  const native = globalThis.fetch;
  t.mock.method(globalThis, 'fetch', (path, options) => native(new URL(path, url), { ...options,
    headers: { ...options.headers, 'x-test-actor': 'administrator', Origin: 'http://test.local' } }));
  const changedOffering = await updateOffering(ids.offering, ids.term, { eligibleGroups: [{ major: 'DMET', semester: 5 }] }, { csrfToken: 'test-token' });
  assert.deepEqual(await getOffering(ids.offering, ids.term), changedOffering);
  const changedSlot = await updateSlot(ids.offering, ids.slot, ids.term, { maximumCapacity: 50, room: 'D1' }, { csrfToken: 'test-token' });
  const reloaded = await getOffering(ids.offering, ids.term);
  assert.deepEqual(reloaded, changedSlot);
  assert.deepEqual(reloaded.data.eligibleGroups, changedOffering.data.eligibleGroups);
  assert.equal(reloaded.data.slots[0].remainingCapacity, 43);
  assert.equal(store.writes, 2);
});
