import { test } from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createApp } from '../src/app.js';
import { createCourseOfferingsService } from '../src/services/courseOfferingsService.js';

const ids = {
  offering: '400000000000000000000001', other: '400000000000000000000002',
  course: '100000000000000000000001', term: '200000000000000000000001',
  instructor: '300000000000000000000001', second: '300000000000000000000002',
};
const slot = (override = {}) => ({ type: 'LECTURE', groupNumber: 2, instructorIds: [ids.second],
  day: 2, startTime: '09:00', endTime: '11:00', room: 'B101', maximumCapacity: 30, ...override });
const doc = () => ({ _id: ids.offering, courseId: ids.course, academicTermId: ids.term,
  eligibleGroups: [{ major: 'CS', semester: 1 }], isPublished: false,
  createdAt: new Date('2026-01-01'), updatedAt: new Date('2026-01-01'),
  slots: [{ _id: '500000000000000000000001', ...slot({ groupNumber: 1, instructorIds: [ids.instructor], day: 1, room: 'B102' }), assignedStudentCount: 6 }] });
const protections = [(req, res, next) => {
  if (!req.headers['x-test-actor']) return res.sendStatus(401);
  if (req.headers['x-test-actor'] !== 'administrator') return res.sendStatus(403);
  if (req.headers['x-csrf-token'] !== 'valid') return res.sendStatus(403);
  next();
}];
async function setup(t, configuration = {}) {
  const documents = [doc(), ...(configuration.extra ?? [])];
  const store = {
    documents, writes: 0,
    term: async (id) => id === ids.term ? { _id: id, academicYear: '2026/2027', season: 'WINTER' } : null,
    offering: async (id, termId) => structuredClone(documents.find(d => d._id === id && d.academicTermId === termId) ?? null),
    courseExists: async (id) => id === ids.course,
    offerings: async (termId) => structuredClone(documents.filter(d => d.academicTermId === termId)),
    instructors: async (values) => values.filter(id => [ids.instructor, ids.second].includes(id)).map(_id => ({ _id })),
    courses: async () => [{ _id: ids.course, courseCode: 'CSEN101', name: 'CS' }],
    instructorDetails: async (values) => values.map(_id => ({ _id, fullName: 'Instructor' })),
    async addSlot(previous, value) {
      if (configuration.stale) return null;
      const current = documents.find(d => d._id === previous._id);
      if (JSON.stringify(current) !== JSON.stringify(previous)) return null;
      const next = structuredClone(previous);
      next.slots.push({ ...value, _id: '500000000000000000000099', assignedStudentCount: 0 });
      next.updatedAt = new Date('2026-01-02');
      documents[0] = next;
      this.writes++;
      return structuredClone(next);
    },
  };
  const server = createApp({ service: createCourseOfferingsService(store), protections }).listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise(resolve => server.close(resolve)));
  async function post(body, headers = {}) {
    const response = await fetch(`http://127.0.0.1:${server.address().port}/api/course-offerings/${ids.offering}/slots?termId=${ids.term}`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', 'x-test-actor': 'administrator', 'x-csrf-token': 'valid', ...headers },
      body: JSON.stringify(body),
    });
    return { status: response.status, json: await response.json() };
  }
  return { store, post };
}

test('add slot preserves existing slot and initializes assignments to zero', async t => {
  const { store, post } = await setup(t);
  const initial = structuredClone(store.documents[0].slots[0]);
  const result = await post(slot());
  assert.equal(result.status, 201);
  assert.equal(result.json.data.slots.length, 2);
  assert.equal(result.json.data.slots[1].assignedStudentCount, 0);
  assert.equal(result.json.data.slots[1].remainingCapacity, 30);
  assert.deepEqual(store.documents[0].slots[0], initial);
  assert.equal(store.writes, 1);
});
for (const bad of [
  { ...slot(), instructorIds: [] }, { ...slot(), instructorIds: ['bad'] },
  { ...slot(), groupNumber: 0 }, { ...slot(), room: '' },
  { ...slot(), endTime: '08:00' }, { ...slot(), assignedStudentCount: 1 },
]) test('invalid slot is rejected without writing', async t => {
  const { store, post } = await setup(t);
  assert.equal((await post(bad)).status, 400);
  assert.equal(store.writes, 0);
});
for (const kind of ['room', 'instructor']) test(`${kind} conflict rejected`, async t => {
  const { store, post } = await setup(t);
  const conflicting = kind === 'room' ? slot({ day: 1, room: 'B102' }) : slot({ day: 1, instructorIds: [ids.instructor] });
  const result = await post(conflicting);
  assert.equal(result.status, 409);
  assert.equal(result.json.error.code, `${kind.toUpperCase()}_CONFLICT`);
  assert.equal(store.writes, 0);
});
test('stale write rejected without creating slot', async t => {
  const { post, store } = await setup(t, { stale: true });
  assert.equal((await post(slot())).status, 409);
  assert.equal(store.writes, 0);
});
test('new slot is protected by administrator and CSRF checks', async t => {
  const { post, store } = await setup(t);
  for (const headers of [{ 'x-test-actor': 'advisor' }, { 'x-csrf-token': '' }, { 'x-test-actor': '' }])
    assert.ok([401, 403].includes((await post(slot(), headers)).status));
  assert.equal(store.writes, 0);
});
