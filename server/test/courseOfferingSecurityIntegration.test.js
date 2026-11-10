import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import express from 'express';
import session from 'express-session';
import publicationRouter from '../src/routes/courseOfferings.js';
import { CourseOffering } from '../src/models/CourseOffering.js';
import { StandardScheduleTemplate } from '../src/models/StandardScheduleTemplate.js';
import { Schedule } from '../src/models/Schedule.js';
import { User } from '../src/models/User.js';
import { createAuthenticatedCourseOfferingsRouter } from '../src/routes/courseOfferingsRoutes.js';
import { issueCsrfToken } from '../src/middleware/csrfProtection.js';
import { CourseOfferingError } from '../src/services/courseOfferingsService.js';

const id = '400000000000000000000001';
const term = '200000000000000000000001';
const slot = '500000000000000000000001';
const calls = [
  ['POST', '', { courseId: id, termId: term, isPublished: false, eligibleGroups: [{ major: 'MET', semester: 1 }], slots: [{ type: 'LECTURE', groupNumber: 1, instructorIds: [id], day: 1, startTime: '09:00', endTime: '10:00', room: 'TEST', maximumCapacity: 10 }] }, 201],
  ['GET', `?termId=${term}`, undefined, 200],
  ['GET', `/${id}?termId=${term}`, undefined, 200],
  ['PATCH', `/${id}?termId=${term}`, { isPublished: false }, 200],
  ['PATCH', `/${id}/slots/${slot}?termId=${term}`, { room: 'TEST2' }, 200],
  ['DELETE', `/${id}?termId=${term}`, undefined, 204],
  ['DELETE', `/${id}/slots/${slot}?termId=${term}`, undefined, 204],
];
async function fixture(t, role, active = true) {
  // Only the User query and domain repository are substituted. Session cookies,
  // trusted identity loading, Administrator checks and CSRF middleware are real.
  t.mock.method(User, 'findById', () => ({ select: () => ({ lean: async () => ({ _id: id, role, accountStatus: active ? 'ACTIVE' : 'INACTIVE' }) }) }));
  const store = new session.MemoryStore();
  const app = express(); app.use(express.json());
  app.use(session({ secret: 'isolated-test-session-signing-key', store, resave: false, saveUninitialized: false }));
  app.get('/api/auth/csrf-token', issueCsrfToken);
  let writes = 0;
  const result = { _id: id };
  const service = Object.fromEntries(['create', 'detail', 'updateOffering', 'updateSlot', 'deleteOffering', 'deleteSlot'].map((name) => [name, async () => { writes++; return result; }]));
  service.list = async () => ({ data: [{ ...result, isPublished: true }, { ...result, _id: slot, isPublished: false }], meta: { page: 1, pageSize: 20, total: 1, totalPages: 1 } });
  app.use('/api/course-offerings', createAuthenticatedCourseOfferingsRouter({ service }));
  app.use('/api/course-offerings', publicationRouter);
  const server = app.listen(0, '127.0.0.1'); await once(server, 'listening');
  t.after(() => new Promise((resolve) => server.close(resolve)));
  const base = `http://127.0.0.1:${server.address().port}`;
  const issuance = await fetch(`${base}/api/auth/csrf-token`);
  const cookie = issuance.headers.get('set-cookie').split(';')[0];
  const token = (await issuance.json()).data.csrfToken;
  const sid = decodeURIComponent(cookie.split('=')[1]).slice(2).split('.')[0];
  const stored = await new Promise((resolve, reject) => store.get(sid, (err, value) => err ? reject(err) : resolve(value)));
  if (role) { stored.userId = id; await new Promise((resolve, reject) => store.set(sid, stored, (err) => err ? reject(err) : resolve())); }
  const request = ([method, path, body], options = {}) => fetch(`${base}/api/course-offerings${path}`, {
    method, headers: { Cookie: cookie, Origin: options.origin ?? base, ...(options.token === null ? {} : { 'X-CSRF-Token': options.token ?? token }), ...(body ? { 'Content-Type': 'application/json' } : {}) },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  return { request, service, writes: () => writes };
}
test('shared session-backed Administrator protections permit all seven CRUD routes', async (t) => {
  const { request } = await fixture(t, 'ADMINISTRATOR');
  for (const call of calls) { const response = await request(call); assert.equal(response.status, call[3], call[0] + call[1]); if (response.status === 204) assert.equal(await response.text(), ''); }
});
for (const [role, status, active] of [[null, 401, true], ['ADVISOR', 403, true], ['ADMINISTRATOR', 401, false]]) test(`shared identity/role rejects ${role ?? 'anonymous'} active=${active}`, async (t) => {
  const f = await fixture(t, role, active);
  for (const call of calls) assert.equal((await f.request(call)).status, status);
  assert.equal(f.writes(), 0);
});
for (const options of [{ token: null }, { token: 'incorrect' }, { origin: 'https://untrusted.invalid' }]) test(`mutation CSRF/origin rejects ${JSON.stringify(options)}`, async (t) => {
  const f = await fixture(t, 'ADMINISTRATOR');
  for (const call of calls.filter(([method]) => method !== 'GET')) assert.equal((await f.request(call, options)).status, 403);
  assert.equal(f.writes(), 0);
  assert.equal((await f.request(calls[1], options)).status, 200);
});
test('domain conflicts retain structured status through production router', async (t) => {
  const f = await fixture(t, 'ADMINISTRATOR');
  f.service.deleteOffering = async () => { throw new CourseOfferingError(409, 'OFFERING_IN_USE', 'Protected reference.'); };
  const response = await f.request(calls[5]); assert.equal(response.status, 409);
  assert.deepEqual(await response.json(), { error: { code: 'OFFERING_IN_USE', message: 'Protected reference.' } });
});

test('Coordinator lists both publication states but cannot access details or any mutation', async (t) => {
  const f = await fixture(t, 'COORDINATOR');
  const response = await f.request(calls[1]); assert.equal(response.status, 200);
  assert.deepEqual((await response.json()).data.map((value) => value.isPublished), [true, false]);
  for (const call of calls.filter((_, i) => i !== 1)) assert.equal((await f.request(call)).status, 403);
  assert.equal((await f.request(['PATCH', `/${id}/publication`, { isPublished: true }])).status, 403);
  assert.equal(f.writes(), 0);
});
test('Req27 publication remains reachable for Administrator with CSRF and its conflict rules', async (t) => {
  const f = await fixture(t, 'ADMINISTRATOR'); let saves = 0;
  const offering = { _id: id, academicTermId: id, slots: [], isPublished: false };
  t.mock.method(CourseOffering, 'findById', () => Object.assign(Promise.resolve(offering), { lean: async () => ({ ...offering }) }));
  t.mock.method(CourseOffering, 'find', () => ({ lean: async () => [] }));
  t.mock.method(CourseOffering, 'findOneAndUpdate', async () => { saves++; offering.isPublished = true; return offering; });
  t.mock.method(Schedule, 'exists', async () => true);
  t.mock.method(StandardScheduleTemplate, 'exists', async () => false);
  const publish = ['PATCH', `/${id}/publication`, { isPublished: true }];
  assert.equal((await f.request(publish, { token: null })).status, 403);
  assert.equal((await f.request(publish, { origin: 'https://untrusted.invalid' })).status, 403);
  assert.equal((await f.request(publish)).status, 200);
  assert.equal((await f.request(['PATCH', `/${id}/publication`, { isPublished: false }])).status, 409);
  assert.equal(saves, 1);
});
