import { test } from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import mongoose from 'mongoose';
import { createApp } from '../src/app.js';
import { CourseOffering } from '../src/models/CourseOffering.js';
import { createCourseOfferingsService, serializeCourseOffering } from '../src/services/courseOfferingsService.js';
import { createOfferingDemo } from '../../client/src/features/course-offerings/createOfferingDemoApi.js';

const ids = { course: '100000000000000000000001', course2: '100000000000000000000002',
  term: '200000000000000000000001', term2: '200000000000000000000002',
  instructor: '300000000000000000000001', instructor2: '300000000000000000000002',
  missing: '900000000000000000000001' };
const payload = () => ({ courseId: ids.course, termId: ids.term,
  eligibleGroups: [{ major: 'CSEN', semester: 3 }], isPublished: false,
  slots: [{ type: 'LECTURE', groupNumber: 1, instructorIds: [ids.instructor], day: 1,
    startTime: '09:00', endTime: '11:00', room: 'C1', maximumCapacity: 30 }] });

function createStore() {
  const documents = [];
  return {
    documents, writes: 0,
    courseExists: async (value) => [ids.course, ids.course2].includes(value.toLowerCase()),
    termExists: async (value) => [ids.term, ids.term2].includes(value.toLowerCase()),
    instructors: async (values) => values.filter((value) => [ids.instructor, ids.instructor2].includes(value)).map((_id) => ({ _id })),
    offerings: async (termId) => documents.filter((value) => String(value.academicTermId) === termId.toLowerCase()),
    async create(value) {
      const document = new CourseOffering(value);
      await document.validate();
      const plain = document.toObject();
      plain.createdAt = plain.updatedAt = new Date('2026-10-04T12:00:00Z');
      documents.push(plain); this.writes += 1;
      return plain;
    },
  };
}

// Test-only stand-ins for the shared protection chain. Production has no
// header-based identity and defaults to rejecting requests until integration.
const protections = [(req, res, next) => {
  if (!req.headers['x-test-actor']) return res.status(401).json({ error: { code: 'UNAUTHENTICATED', message: 'Authentication required.' } });
  if (req.headers['x-test-actor'] !== 'administrator') return res.status(403).json({ error: { code: 'FORBIDDEN', message: 'Forbidden.' } });
  if (req.headers['x-csrf-token'] !== 'test-token') return res.status(403).json({ error: { code: 'CSRF_INVALID', message: 'Invalid CSRF token.' } });
  next();
}];

async function fixture(t, options = {}) {
  const store = createStore();
  const service = createCourseOfferingsService(store);
  const server = createApp({ service, protections, ...options }).listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise((resolve) => server.close(resolve)));
  const url = `http://127.0.0.1:${server.address().port}/api/course-offerings`;
  const post = async (body, headers = {}, suffix = '') => {
    const response = await fetch(url + suffix, { method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-test-actor': 'administrator', 'X-CSRF-Token': 'test-token', ...headers },
      body: typeof body === 'string' ? body : JSON.stringify(body) });
    return { status: response.status, body: await response.json() };
  };
  return { store, post, url };
}

test('201 creation uses canonical model, publication, IDs, timestamps and derived capacity', async (t) => {
  const { store, post } = await fixture(t);
  const input = payload(); input.isPublished = true;
  input.eligibleGroups.push({ major: 'DMET', semester: 5 });
  const result = await post(input);
  assert.equal(result.status, 201);
  assert.equal(result.body.data.academicTermId, ids.term);
  assert.equal(result.body.data.isPublished, true);
  assert.equal(result.body.data.slots[0].assignedStudentCount, 0);
  assert.equal(result.body.data.slots[0].remainingCapacity, 30);
  assert.match(result.body.data.slots[0]._id, /^[a-f0-9]{24}$/);
  assert.equal(result.body.data.createdAt, '2026-10-04T12:00:00.000Z');
  assert.equal(result.body.data.eligibleGroups.length, 2);
  assert.equal(store.writes, 1);
  assert.equal('remainingCapacity' in store.documents[0].slots[0], false);
  assert.equal('__v' in result.body.data, false);
});

for (const [field, code] of [['courseId', 'COURSE_NOT_FOUND'], ['termId', 'ACADEMIC_TERM_NOT_FOUND'], ['instructorIds', 'INSTRUCTOR_NOT_FOUND']]) {
  test(`nonexistent ${field} returns 404 without saving`, async (t) => {
    const { store, post } = await fixture(t); const input = payload();
    if (field === 'instructorIds') input.slots[0][field] = [ids.missing]; else input[field] = ids.missing;
    const result = await post(input);
    assert.equal(result.status, 404); assert.equal(result.body.error.code, code); assert.equal(store.writes, 0);
  });
}

const invalid = {
  'unknown body field': (p) => { p.actor = 'administrator'; },
  'unknown query': () => {},
  'malformed course ID': (p) => { p.courseId = 'CSEN 102'; },
  'malformed term ID': (p) => { p.termId = 'winter'; },
  'missing term ID': (p) => { delete p.termId; },
  'invalid publication': (p) => { p.isPublished = 'true'; },
  'empty eligible groups': (p) => { p.eligibleGroups = []; },
  'empty major': (p) => { p.eligibleGroups[0].major = ' '; },
  'invalid semester': (p) => { p.eligibleGroups[0].semester = 0; },
  'empty slots': (p) => { p.slots = []; },
  'invalid slot type': (p) => { p.slots[0].type = 'SEMINAR'; },
  'invalid group number': (p) => { p.slots[0].groupNumber = 0; },
  'fractional group number': (p) => { p.slots[0].groupNumber = 1.5; },
  'empty instructors': (p) => { p.slots[0].instructorIds = []; },
  'malformed instructor': (p) => { p.slots[0].instructorIds = ['bad']; },
  'duplicate instructor': (p) => { p.slots[0].instructorIds.push(ids.instructor); },
  'invalid day': (p) => { p.slots[0].day = 8; },
  'invalid time': (p) => { p.slots[0].startTime = '25:00'; },
  'noncanonical time': (p) => { p.slots[0].startTime = '9:00'; },
  'reversed time': (p) => { p.slots[0].endTime = '08:00'; },
  'equal time': (p) => { p.slots[0].endTime = '09:00'; },
  'empty room': (p) => { p.slots[0].room = ' '; },
  'negative capacity': (p) => { p.slots[0].maximumCapacity = -1; },
  'fractional capacity': (p) => { p.slots[0].maximumCapacity = 1.5; },
  'browser assigned count': (p) => { p.slots[0].assignedStudentCount = 1; },
  'browser remaining capacity': (p) => { p.slots[0].remainingCapacity = 300; },
};
for (const [name, mutate] of Object.entries(invalid)) {
  test(`${name}: 400 and no partial save`, async (t) => {
    const { store, post } = await fixture(t); const input = payload(); mutate(input);
    const result = await post(input, {}, name === 'unknown query' ? '?termId=wrong' : '');
    assert.equal(result.status, 400); assert.equal(result.body.error.code, 'VALIDATION_ERROR'); assert.equal(store.writes, 0);
  });
}

test('duplicate course/term produces 409; different term succeeds', async (t) => {
  const { store, post } = await fixture(t);
  assert.equal((await post(payload())).status, 201);
  assert.equal((await post(payload())).status, 409);
  const input = payload(); input.termId = ids.term2;
  assert.equal((await post(input)).status, 201); assert.equal(store.writes, 2);
});

for (const kind of ['room', 'instructor']) {
  test(`${kind} conflict against existing unpublished offering returns 409`, async (t) => {
    const { store, post } = await fixture(t); await post(payload());
    const input = payload(); input.courseId = ids.course2;
    if (kind === 'room') input.slots[0].instructorIds = [ids.instructor2]; else input.slots[0].room = 'D2';
    const result = await post(input);
    assert.equal(result.status, 409); assert.equal(result.body.error.code, `${kind.toUpperCase()}_CONFLICT`); assert.equal(store.writes, 1);
  });
  test(`${kind} conflict within submission causes no partial save`, async (t) => {
    const { store, post } = await fixture(t); const input = payload();
    const second = { ...input.slots[0], groupNumber: 2 };
    if (kind === 'room') second.instructorIds = [ids.instructor2]; else second.room = 'D2';
    input.slots.push(second);
    assert.equal((await post(input)).status, 409); assert.equal(store.writes, 0);
  });
}

test('multiple slots of every type, multiple instructors, adjacency and day differences succeed', async (t) => {
  const { post } = await fixture(t); const input = payload();
  input.slots = ['LECTURE', 'LECTURE', 'TUTORIAL', 'TUTORIAL', 'LAB', 'LAB'].map((type, i) => ({
    ...input.slots[0], type, groupNumber: i + 1, day: i + 1, instructorIds: [ids.instructor, ids.instructor2],
  }));
  const result = await post(input); assert.equal(result.status, 201); assert.equal(result.body.data.slots.length, 6);
  const next = payload(); next.courseId = ids.course2;
  next.slots[0].startTime = '11:00'; next.slots[0].endTime = '12:00';
  assert.equal((await post(next)).status, 201);
});

test('manual zero-lab course, zero capacity and omitted publication are supported', async (t) => {
  const { post } = await fixture(t); const input = payload(); delete input.isPublished;
  input.slots[0].maximumCapacity = 0;
  const result = await post(input); assert.equal(result.status, 201);
  assert.equal(result.body.data.isPublished, false); assert.equal(result.body.data.slots[0].remainingCapacity, 0);
});

test('concurrent conflicting creation in one service instance permits only one', async (t) => {
  const { post, store } = await fixture(t); const input = payload(); input.courseId = ids.course2;
  const results = await Promise.all([post(payload()), post(input)]);
  assert.deepEqual(results.map((r) => r.status).sort(), [201, 409]); assert.equal(store.writes, 1);
});

test('concurrent duplicate course/term requests create only one offering', async (t) => {
  const { post, store } = await fixture(t);
  const results = await Promise.all([post(payload()), post(payload())]);
  assert.deepEqual(results.map((result) => result.status).sort(), [201, 409]);
  assert.equal(store.writes, 1);
});

test('valid first slot and invalid later slot save nothing', async (t) => {
  const { post, store } = await fixture(t); const input = payload();
  input.slots.push({ ...input.slots[0], day: 2, endTime: '08:00' });
  assert.equal((await post(input)).status, 400);
  assert.equal(store.writes, 0); assert.equal(store.documents.length, 0);
});

test('database duplicate-key race is mapped to 409', async (t) => {
  const store = createStore(); store.create = async () => { throw Object.assign(new Error('duplicate'), { code: 11000 }); };
  const { post } = await fixture(t, { service: createCourseOfferingsService(store) });
  assert.equal((await post(payload())).status, 409);
});

test('unexpected database error is sanitized', async (t) => {
  const store = createStore(); store.courseExists = async () => { throw new Error('secret connection details'); };
  const { post } = await fixture(t, { service: createCourseOfferingsService(store) });
  const result = await post(payload()); assert.equal(result.status, 500);
  assert.equal(JSON.stringify(result.body).includes('secret'), false);
});

test('default route fails closed without shared security', async (t) => {
  const { post, store } = await fixture(t, { protections: undefined });
  const result = await post(payload()); assert.equal(result.status, 503);
  assert.equal(result.body.error.code, 'AUTH_INTEGRATION_REQUIRED'); assert.equal(store.writes, 0);
});

test('provided protection chain denies missing/wrong actor and invalid CSRF', async (t) => {
  const { post, store } = await fixture(t);
  assert.equal((await post(payload(), { 'x-test-actor': '' })).status, 401);
  assert.equal((await post(payload(), { 'x-test-actor': 'advisor' })).status, 403);
  assert.equal((await post(payload(), { 'X-CSRF-Token': 'wrong' })).status, 403);
  assert.equal(store.writes, 0);
});

test('malformed JSON returns approved 400 envelope', async (t) => {
  const { post } = await fixture(t); assert.equal((await post('{')).status, 400);
});

test('remaining calculation reflects maintained counts without storing another field', () => {
  const document = new CourseOffering({ ...payload(), academicTermId: ids.term,
    slots: [{ ...payload().slots[0], assignedStudentCount: 8 }] }).toObject();
  document.createdAt = document.updatedAt = new Date();
  assert.equal(serializeCourseOffering(document).slots[0].remainingCapacity, 22);
  assert.equal('remainingCapacity' in document.slots[0], false);
});

test('temporary frontend API helper submits to HTTP endpoint and reports success/errors', async (t) => {
  const { url } = await fixture(t); const nativeFetch = globalThis.fetch;
  t.mock.method(globalThis, 'fetch', (path, options) => nativeFetch(new URL(path, url), {
    ...options, headers: { ...options.headers, 'x-test-actor': 'administrator' },
  }));
  const result = await createOfferingDemo(payload(), { csrfToken: 'test-token' });
  assert.equal(result.data.slots[0].remainingCapacity, 30);
  await assert.rejects(createOfferingDemo(payload(), { csrfToken: 'test-token' }), (error) => error.status === 409);
});

test('canonical Mongoose validator rejects count exceeding capacity', async () => {
  const document = new CourseOffering({ ...payload(), academicTermId: ids.term,
    slots: [{ ...payload().slots[0], assignedStudentCount: 31 }] });
  await assert.rejects(document.validate());
  assert.ok(mongoose.isValidObjectId(document._id));
});
