import test from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { createServer } from 'vite';
import { createOffering, listOfferings, getOffering, updateOffering, updateSlot } from '../src/api/courseOfferingsApi.js';
import { createLatestOfferingRequest } from '../src/features/course-offerings/useOfferingRequest.js';
import { offeringChanges, slotChanges, toSlotInput, toEligibleGroups } from '../src/features/course-offerings/offeringFormValues.js';

const termId = '200000000000000000000001';
const offeringId = '400000000000000000000001';
const slotId = '500000000000000000000001';
const instructorId = '300000000000000000000001';
const slot = { _id: slotId, type: 'LECTURE', groupNumber: 1, day: 1, startTime: '09:00', endTime: '11:00',
  room: 'C1', instructorIds: [instructorId], instructors: [{ fullName: 'Instructor One' }], maximumCapacity: 30, assignedStudentCount: 7, remainingCapacity: 23 };
const offering = { _id: offeringId, courseId: '100000000000000000000001', academicTermId: termId, isPublished: true,
  course: { courseCode: 'CSEN 102', name: 'Computer Science' }, academicTerm: { academicYear: '2026/2027', season: 'WINTER' },
  eligibleGroups: [{ major: 'MET', semester: 1 }], slots: [slot] };
const editedSlot = { ...slot, instructorIds: instructorId };

test('all five resource calls retain endpoint semantics, credentials, CSRF, cancellation and envelopes', async (t) => {
  const calls = []; const signal = new AbortController().signal;
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    calls.push({ url, options });
    return { ok: true, status: 200, json: async () => ({ data: offering }) };
  });
  await createOffering({ courseId: offering.courseId }, { signal, csrfToken: 'test-token' });
  await listOfferings({ termId }, { signal });
  await getOffering(offeringId, termId, { signal });
  await updateOffering(offeringId, termId, { isPublished: false }, { signal, csrfToken: 'test-token' });
  await updateSlot(offeringId, slotId, termId, { room: 'C2' }, { signal, csrfToken: 'test-token' });
  assert.deepEqual(calls.map(({ options }) => options.method), ['POST', 'GET', 'GET', 'PATCH', 'PATCH']);
  assert.deepEqual(calls.map(({ url }) => url), ['/api/course-offerings', `/api/course-offerings?termId=${termId}&page=1&pageSize=20`,
    `/api/course-offerings/${offeringId}?termId=${termId}`, `/api/course-offerings/${offeringId}?termId=${termId}`,
    `/api/course-offerings/${offeringId}/slots/${slotId}?termId=${termId}`]);
  for (const { options } of calls) { assert.equal(options.credentials, 'include'); assert.equal(options.signal, signal); }
  for (const i of [0, 3, 4]) assert.equal(calls[i].options.headers['X-CSRF-Token'], 'test-token');
  for (const i of [1, 2]) assert.equal(calls[i].options.headers, undefined);
  assert.deepEqual(JSON.parse(calls[4].options.body), { room: 'C2' });
});
for (const status of [400, 401, 403, 409, 503]) test(`resource API preserves structured ${status} failure and never retries`, async (t) => {
  let calls = 0; const error = { code: 'TEST_ERROR', message: 'Denied', details: [{ field: 'body.room', message: 'Conflict' }] };
  t.mock.method(globalThis, 'fetch', async () => { calls++; return { ok: false, status, json: async () => ({ error }) }; });
  await assert.rejects(updateSlot(offeringId, slotId, termId, { room: 'C2' }), (value) => {
    assert.deepEqual(value, { status, ...error }); return true;
  });
  assert.equal(calls, 1);
});
test('network, cancellation, unreadable and incomplete responses remain distinct', async (t) => {
  t.mock.method(globalThis, 'fetch', async () => { throw new TypeError('private transport internals'); });
  await assert.rejects(listOfferings({ termId }), (value) => value.code === 'NETWORK_ERROR' && value.status === undefined && !value.message.includes('private'));
  const abort = new DOMException('Cancelled', 'AbortError');
  t.mock.method(globalThis, 'fetch', async () => { throw abort; });
  await assert.rejects(listOfferings({ termId }), (value) => value === abort);
  t.mock.method(globalThis, 'fetch', async () => ({ ok: false, status: 502, json: async () => { throw new SyntaxError('private proxy response'); } }));
  await assert.rejects(listOfferings({ termId }), (value) => value.code === 'INVALID_RESPONSE' && value.status === 502);
  t.mock.method(globalThis, 'fetch', async () => ({ ok: true, status: 200, json: async () => ({}) }));
  await assert.rejects(listOfferings({ termId }), (value) => value.code === 'INVALID_RESPONSE');
});
test('form payloads normalize entered values while excluding IDs and server-owned counts', () => {
  const input = toSlotInput({ ...editedSlot, room: ' C1 ', groupNumber: '1', maximumCapacity: '30', assignedStudentCount: 999, remainingCapacity: 999 });
  assert.deepEqual(input, { type: 'LECTURE', groupNumber: 1, day: 1, startTime: '09:00', endTime: '11:00', room: 'C1', maximumCapacity: 30, instructorIds: [instructorId] });
  assert.deepEqual(toEligibleGroups([{ major: ' MET ', semester: '1', key: 'client-only' }]), [{ major: 'MET', semester: 1 }]);
  assert.deepEqual(slotChanges(slot, editedSlot), {});
  assert.deepEqual(slotChanges(slot, { ...editedSlot, maximumCapacity: '40' }), { maximumCapacity: 40 });
  assert.deepEqual(offeringChanges(offering, offering.eligibleGroups, false), { isPublished: false });
  assert.deepEqual(offeringChanges(offering, offering.eligibleGroups, true), {});
});
test('obsolete requests cannot restore old selection or finish a newer loading state even if abort is ignored', async () => {
  const request = createLatestOfferingRequest(); const events = []; let resolveOld; let oldSignal;
  const callbacks = (name) => ({ start: () => events.push(`${name}:start`), success: (value) => events.push(value), failure: () => events.push(`${name}:error`), finish: () => events.push(`${name}:finish`) });
  const old = request.run((signal) => { oldSignal = signal; return new Promise((resolve) => { resolveOld = resolve; }); }, callbacks('old'));
  await request.run(async () => 'new data', callbacks('new'));
  resolveOld('stale data'); await old;
  assert.equal(oldSignal.aborted, true);
  assert.deepEqual(events, ['old:start', 'new:start', 'new data', 'new:finish']);
});
test('term/navigation cancellation suppresses late success and error callbacks', async () => {
  for (const fails of [false, true]) {
    const request = createLatestOfferingRequest(); let settle; const events = [];
    const running = request.run(() => new Promise((resolve, reject) => { settle = fails ? reject : resolve; }), {
      start: () => events.push('loading'), success: () => events.push('success'), failure: () => events.push('error'), finish: () => events.push('finished'),
    });
    request.cancel(); settle(fails ? new Error('Late failure') : 'Late success'); await running;
    assert.deepEqual(events, ['loading']);
  }
});
test('current request reports failures and clears pending state without treating 403 as logout', async () => {
  const request = createLatestOfferingRequest(); const events = [];
  await request.run(async () => { throw { status: 403, code: 'FORBIDDEN' }; }, {
    start: () => events.push('loading'), success: () => assert.fail(), failure: (value) => events.push(value), finish: () => events.push('finished'),
  });
  assert.deepEqual(events, ['loading', { status: 403, code: 'FORBIDDEN' }, 'finished']);
});

test('actual rendered feature components expose accessible fields, read-only counts, details and empty states', async (t) => {
  // Uses installed Vite/React only. This is static render verification, not browser E2E.
  const root = fileURLToPath(new URL('../', import.meta.url));
  const vite = await createServer({ root, configFile: `${root}vite.config.js`, server: { middlewareMode: true, hmr: false, ws: false, watch: null }, logLevel: 'error' });
  t.after(() => vite.close());
  const { OfferingField, OfferingError, SlotFields } = await vite.ssrLoadModule('/src/features/course-offerings/CourseOfferingFields.jsx');
  const { CourseOfferingDetails } = await vite.ssrLoadModule('/src/features/course-offerings/CourseOfferingDetails.jsx');
  const { CourseOfferingsList } = await vite.ssrLoadModule('/src/features/course-offerings/CourseOfferingsList.jsx');
  const { OfferingUpdateForm } = await vite.ssrLoadModule('/src/features/course-offerings/OfferingUpdateForm.jsx');
  const { CreateCourseOfferingPage } = await vite.ssrLoadModule('/src/pages/CreateCourseOfferingPage.jsx');
  const render = (component, props = {}) => renderToStaticMarkup(createElement(MemoryRouter, null, createElement(component, props)));
  const field = render(OfferingField, { label: 'Room', field: 'body.room', error: { details: [{ field: 'body.room', message: 'Overlapping room booking.' }] }, children: (props) => createElement('input', props) });
  const id = field.match(/<input[^>]* id="([^"]+)"/)[1];
  assert.ok(field.includes(`for="${id}"`)); assert.ok(field.includes('aria-invalid="true"')); assert.ok(field.includes(`aria-describedby="${id}-error"`));
  assert.ok(field.includes('Overlapping room booking.'));
  assert.ok(render(OfferingError, { error: { status: 409, code: 'OFFERING_IN_USE', message: 'Protected schedule.' } }).includes('role="alert"'));
  const controls = render(SlotFields, { slot: editedSlot, onChange: () => {}, minimumCapacity: 7 });
  assert.ok(controls.includes('step="60"')); assert.ok(controls.includes('min="7"')); assert.ok(controls.includes('Monday'));
  assert.ok(!controls.includes('name="body.assignedStudentCount"')); assert.ok(!controls.includes('name="body.remainingCapacity"'));
  const details = render(CourseOfferingDetails, { offering });
  for (const value of ['CSEN 102', 'Computer Science', '2026/2027', 'WINTER', 'MET', 'Published', 'Instructor One', 'Monday', '09:00', 'C1', '>30<', '>7<', '>23<']) assert.ok(details.includes(value), value);
  assert.ok(details.includes('<caption')); assert.ok(details.includes('scope="col"')); assert.ok(details.includes('tabindex="0"'));
  const result = { data: [offering, { ...offering, _id: 'other', isPublished: false }], meta: { page: 1, total: 2, totalPages: 1 } };
  const list = render(CourseOfferingsList, { result, busy: true });
  assert.ok(list.includes('Unpublished')); assert.ok(list.includes('Published')); assert.equal((list.match(/\sdisabled=""/g) ?? []).length, 4);
  const empty = render(CourseOfferingsList, { result: { data: [], meta: { page: 1, total: 0, totalPages: 0 } } });
  assert.ok(empty.includes('No offerings for the selected term.')); assert.ok(empty.includes('0 pages'));
  const update = render(OfferingUpdateForm, { offering, csrfToken: '', onBusyChange: () => {} });
  assert.ok(update.includes('Current assigned students: 7')); assert.ok(update.includes('Current remaining capacity: 23'));
  assert.ok(!update.includes('name="body.courseId"')); assert.ok(!update.includes('name="body.academicTermId"'));
  const create = render(CreateCourseOfferingPage);
  for (const name of ['body.courseId', 'body.termId', 'body.slots.0.room', 'body.slots.0.instructorIds']) assert.ok(create.includes(`name="${name}"`));
  assert.ok(create.includes('View course offerings')); assert.ok(!create.includes('<pre'));
});

test('mutations issue the current session CSRF token automatically, including bodyless DELETE', async (t) => {
  const { deleteOffering } = await import('../src/api/courseOfferingsApi.js');
  const calls = [];
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    calls.push({ url, options });
    if (url === '/api/auth/csrf-token') return { ok: true, status: 200, json: async () => ({ data: { csrfToken: `session-token-${calls.length}` } }) };
    return { ok: true, status: options.method === 'DELETE' ? 204 : 200, json: async () => ({ data: offering }) };
  });
  await createOffering({ courseId: offering.courseId });
  await updateOffering(offeringId, termId, { isPublished: false });
  await deleteOffering(offeringId, termId);
  assert.deepEqual(calls.map(({ options }) => options.method), ['GET', 'POST', 'GET', 'PATCH', 'GET', 'DELETE']);
  for (const i of [1, 3, 5]) assert.equal(calls[i].options.headers['X-CSRF-Token'], `session-token-${i}`);
  for (const { options } of calls) assert.equal(options.credentials, 'include');
  assert.equal(calls[5].options.body, undefined);
});
test('failed or missing CSRF issuance prevents mutation submission', async (t) => {
  for (const response of [{ ok: false, status: 403, json: async () => ({ error: { code: 'CSRF_INVALID', message: 'Denied' } }) },
    { ok: true, status: 200, json: async () => ({ data: {} }) }]) {
    let calls = 0;
    t.mock.method(globalThis, 'fetch', async (url) => { calls++; assert.equal(url, '/api/auth/csrf-token'); return response; });
    await assert.rejects(createOffering({}), (error) => ['CSRF_INVALID', 'CSRF_TOKEN_UNAVAILABLE'].includes(error.code));
    assert.equal(calls, 1);
  }
});
