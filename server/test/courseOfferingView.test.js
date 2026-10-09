import { test } from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createApp } from '../src/app.js';
import { createCourseOfferingsService } from '../src/services/courseOfferingsService.js';
import { listOfferings, getOffering } from '../../client/src/api/courseOfferingsApi.js';

const termId = '200000000000000000000001';
const otherTerm = '200000000000000000000002';
const missing = '900000000000000000000001';
const courseId = '100000000000000000000001';
const instructorId = '300000000000000000000001';
const offeringId = (n) => `40000000000000000000000${n}`;
function document(n, term = termId) {
  return { _id: offeringId(n), courseId, academicTermId: term,
    eligibleGroups: [{ major: 'MET', semester: 1 }, { major: 'DMET', semester: 2 }], isPublished: n === 1,
    createdAt: new Date('2026-10-04T12:00:00Z'), updatedAt: new Date('2026-10-04T12:00:00Z'),
    slots: ['LECTURE', 'TUTORIAL', 'LAB', 'LECTURE'].map((type, i) => ({
      _id: `50000000000000000000000${i}`, type, groupNumber: i + 1, instructorIds: [instructorId],
      day: i + 1, startTime: '09:00', endTime: '11:00', room: `C${i}`, maximumCapacity: 30,
      assignedStudentCount: i === 3 ? 30 : 7,
    })) };
}
const readProtections = [(req, res, next) => {
  const actor = req.headers['x-test-actor'];
  if (!actor) return res.status(401).json({ error: { code: 'UNAUTHENTICATED', message: 'Authentication required.' } });
  if (actor !== 'administrator') return res.status(403).json({ error: { code: 'FORBIDDEN', message: 'Administrator required.' } });
  next();
}];
async function fixture(t, { documents = [document(2), document(3, otherTerm), document(1)], security = true, fail = false } = {}) {
  const before = structuredClone(documents);
  const store = { writes: 0,
    term: async (value) => value === termId || value === otherTerm ? { _id: value, academicYear: '2026/2027', season: 'WINTER' } : null,
    list: async (value, page, pageSize) => {
      if (fail) throw new Error('private database details');
      const rows = documents.filter((d) => d.academicTermId === value).sort((a, b) => a._id.localeCompare(b._id));
      return { documents: rows.slice((page - 1) * pageSize, page * pageSize), total: rows.length };
    },
    offering: async (value, term) => documents.find((d) => d._id === value && d.academicTermId === term),
    courses: async () => [{ _id: courseId, courseCode: 'CSEN 102', name: 'Introduction to Computer Science', privateField: 'hidden' }],
    instructorDetails: async () => [{ _id: instructorId, fullName: 'Instructor One', password: 'hidden' }],
    create: async () => { store.writes++; throw new Error('Reads must never create'); },
  };
  const server = createApp({ service: createCourseOfferingsService(store), readProtections: security ? readProtections : undefined }).listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(async () => { await new Promise((resolve) => server.close(resolve)); assert.equal(store.writes, 0); assert.deepEqual(documents, before); });
  const url = `http://127.0.0.1:${server.address().port}/api/course-offerings`;
  const get = async (suffix = `?termId=${termId}`, actor = 'administrator') => {
    const response = await fetch(url + suffix, { headers: actor ? { 'x-test-actor': actor } : {} });
    return { status: response.status, body: await response.json() };
  };
  return { get, store, url };
}

test('list returns both publication states, only selected term, full fields and default metadata', async (t) => {
  const { get } = await fixture(t); const { status, body } = await get();
  assert.equal(status, 200); assert.deepEqual(body.meta, { page: 1, pageSize: 20, total: 2, totalPages: 1 });
  assert.deepEqual(body.data.map((d) => d._id), [offeringId(1), offeringId(2)]);
  assert.deepEqual(body.data.map((d) => d.isPublished), [true, false]);
  for (const value of body.data) {
    assert.equal(value.courseId, courseId); assert.equal(value.academicTermId, termId);
    assert.deepEqual(value.course, { _id: courseId, courseCode: 'CSEN 102', name: 'Introduction to Computer Science' });
    assert.deepEqual(value.academicTerm, { _id: termId, academicYear: '2026/2027', season: 'WINTER' });
    assert.deepEqual(value.eligibleGroups, document(1).eligibleGroups);
    assert.equal(value.createdAt, '2026-10-04T12:00:00.000Z'); assert.equal(value.updatedAt, value.createdAt);
    assert.equal(value.slots.length, 4);
    value.slots.forEach((slot, i) => assert.deepEqual(slot, { ...document(1).slots[i],
      remainingCapacity: i === 3 ? 0 : 23, instructors: [{ _id: instructorId, fullName: 'Instructor One' }] }));
  }
  assert.equal(JSON.stringify(body).includes('hidden'), false);
});
test('valid empty term succeeds', async (t) => {
  const { get } = await fixture(t, { documents: [] }); const result = await get();
  assert.equal(result.status, 200); assert.deepEqual(result.body, { data: [], meta: { page: 1, pageSize: 20, total: 0, totalPages: 0 } });
});
test('detail retains complete published and unpublished offering details', async (t) => {
  const { get } = await fixture(t);
  for (const n of [1, 2]) {
    const result = await get(`/${offeringId(n)}?termId=${termId}`);
    assert.equal(result.status, 200); assert.deepEqual(Object.keys(result.body), ['data']);
    assert.equal(result.body.data._id, offeringId(n)); assert.equal(result.body.data.isPublished, n === 1);
    const list = await get(); assert.deepEqual(result.body.data, list.body.data[n - 1]);
  }
});
for (const suffix of ['', '?termId=bad', `?termId=${termId}&page=0`, `?termId=${termId}&page=-1`,
  `?termId=${termId}&page=1.5`, `?termId=${termId}&page=abc`, `?termId=${termId}&pageSize=101`,
  `?termId=${termId}&pageSize=0`, `?termId=${termId}&page=9007199254740992`,
  `?termId=${termId}&sort=name`, `?termId=${termId}&termId=${otherTerm}`,
  `/bad?termId=${termId}`, `/${offeringId(1)}`, `/${offeringId(1)}?termId=bad`,
  `/${offeringId(1)}?termId=${termId}&page=1`]) {
  test(`strict validation rejects ${suffix || 'missing termId'}`, async (t) => {
    const { get } = await fixture(t); const result = await get(suffix);
    assert.equal(result.status, 400); assert.equal(result.body.error.code, 'VALIDATION_ERROR'); assert.ok(result.body.error.details.length);
  });
}
for (const [suffix, code] of [[`?termId=${missing}`, 'ACADEMIC_TERM_NOT_FOUND'],
  [`/${offeringId(1)}?termId=${missing}`, 'ACADEMIC_TERM_NOT_FOUND'],
  [`/${missing}?termId=${termId}`, 'COURSE_OFFERING_NOT_FOUND'],
  [`/${offeringId(3)}?termId=${termId}`, 'COURSE_OFFERING_NOT_FOUND']]) {
  test(`404 for ${suffix}`, async (t) => {
    const { get } = await fixture(t); const result = await get(suffix);
    assert.equal(result.status, 404); assert.equal(result.body.error.code, code);
  });
}
test('stable pagination, upper pageSize bound and beyond-last page', async (t) => {
  const { get } = await fixture(t);
  for (const page of [1, 2, 3]) {
    const result = await get(`?termId=${termId}&page=${page}&pageSize=1`);
    assert.equal(result.status, 200); assert.deepEqual(result.body.meta, { page, pageSize: 1, total: 2, totalPages: 2 });
    assert.deepEqual(result.body.data.map((d) => d._id), page <= 2 ? [offeringId(page)] : []);
  }
  assert.equal((await get(`?termId=${termId}&pageSize=100`)).status, 200);
});
for (const suffix of [`?termId=${termId}`, `/${offeringId(1)}?termId=${termId}`]) {
  test(`read authorization and no CSRF requirement: ${suffix}`, async (t) => {
    const { get } = await fixture(t);
    assert.equal((await get(suffix, null)).status, 401);
    assert.equal((await get(suffix, 'student')).status, 403);
    assert.equal((await get(suffix)).status, 200);
  });
  test(`fail-closed without shared read protections: ${suffix}`, async (t) => {
    const { get } = await fixture(t, { security: false });
    assert.equal((await get(suffix)).status, 503);
  });
}
test('database failure gives sanitized 500', async (t) => {
  const { get } = await fixture(t, { fail: true }); const result = await get();
  assert.equal(result.status, 500); assert.deepEqual(result.body, { error: { code: 'INTERNAL_ERROR', message: 'An unexpected server error occurred.' } });
});
test('Course Offerings read resource functions preserve envelopes, credentials, abort signals and omits CSRF', async (t) => {
  const original = globalThis.fetch; t.after(() => { globalThis.fetch = original; });
  const signal = new AbortController().signal; const calls = [];
  globalThis.fetch = async (url, options) => { calls.push({ url, options }); return { ok: true, json: async () => ({ data: [], meta: {} }) }; };
  assert.deepEqual(await listOfferings({ termId }, { signal }), { data: [], meta: {} });
  await getOffering(offeringId(1), termId);
  assert.equal(calls[0].options.credentials, 'include'); assert.equal(calls[0].options.signal, signal);
  assert.equal(calls[0].options.headers, undefined); assert.equal(calls[0].url, `/api/course-offerings?termId=${termId}&page=1&pageSize=20`);
  assert.equal(calls[1].url, `/api/course-offerings/${offeringId(1)}?termId=${termId}`);
  globalThis.fetch = async () => ({ ok: false, status: 403, json: async () => ({ error: { code: 'FORBIDDEN', message: 'Forbidden' } }) });
  await assert.rejects(listOfferings({ termId }), (e) => e.status === 403 && e.code === 'FORBIDDEN');
  globalThis.fetch = async () => { throw new TypeError('offline'); };
  await assert.rejects(listOfferings({ termId }), (e) => e.code === 'NETWORK_ERROR');
  const aborted = new DOMException('Aborted', 'AbortError'); globalThis.fetch = async () => { throw aborted; };
  await assert.rejects(listOfferings({ termId }), (e) => e === aborted);
});

test('Course Offerings read resource functions retrieve list and selected detail through the actual HTTP routes', async (t) => {
  const { url } = await fixture(t);
  const original = globalThis.fetch;
  t.after(() => { globalThis.fetch = original; });
  globalThis.fetch = (path, options) => original(url + path.replace('/api/course-offerings', ''), {
    ...options, headers: { 'x-test-actor': 'administrator' },
  });
  const list = await listOfferings({ termId });
  const detail = await getOffering(list.data[0]._id, termId);
  assert.equal(list.data.length, 2);
  assert.deepEqual(detail.data, list.data[0]);
});

test('canonical list enriches course credit hours without replacing the immutable course ID', async (t) => {
  const { get, store } = await fixture(t);
  store.courses = async () => [{ _id: courseId, courseCode: 'CSEN 102', name: 'Computer Science', creditHours: 4 }];
  const response = await get();
  assert.equal(response.status, 200);
  for (const offering of response.body.data) {
    assert.equal(offering.courseId, courseId);
    assert.equal(offering.course.creditHours, 4);
  }
});
