import test from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';
import { deleteOffering, deleteSlot } from '../src/api/courseOfferingsApi.js';

const termId = '200000000000000000000001';
const offeringId = '400000000000000000000001';
const slotId = '500000000000000000000001';
const otherSlotId = '500000000000000000000002';
const offering = { _id: offeringId, academicTermId: termId, course: { courseCode: 'CSEN 102' },
  slots: [{ _id: slotId, type: 'LECTURE', groupNumber: 1 }, { _id: otherSlotId, type: 'LAB', groupNumber: 2 }] };
async function modules(t) {
  const root = fileURLToPath(new URL('../', import.meta.url));
  const vite = await createServer({ root, configFile: `${root}vite.config.js`, server: { middlewareMode: true, hmr: false, ws: false, watch: null }, logLevel: 'error' });
  t.after(() => vite.close());
  return { ...await vite.ssrLoadModule('/src/features/course-offerings/offeringDeletion.js'),
    ...await vite.ssrLoadModule('/src/features/course-offerings/OfferingDeleteActions.jsx'),
    ...await vite.ssrLoadModule('/src/features/course-offerings/CourseOfferingDetails.jsx'),
    ...await vite.ssrLoadModule('/src/features/course-offerings/CourseOfferingFields.jsx') };
}
test('DELETE resource calls send CSRF without a body and never parse empty 204', async (t) => {
  const calls = []; const signal = new AbortController().signal;
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    calls.push({ url, options }); return { ok: true, status: 204, json: () => assert.fail('204 must not be parsed') };
  });
  assert.equal(await deleteOffering(offeringId, termId, { csrfToken: 'test-token', signal }), undefined);
  assert.equal(await deleteSlot(offeringId, slotId, termId, { csrfToken: 'test-token', signal }), undefined);
  assert.deepEqual(calls.map((call) => call.url), [`/api/course-offerings/${offeringId}?termId=${termId}`, `/api/course-offerings/${offeringId}/slots/${slotId}?termId=${termId}`]);
  for (const { options } of calls) {
    assert.equal(options.method, 'DELETE'); assert.equal(options.body, undefined); assert.equal(options.headers['Content-Type'], undefined);
    assert.equal(options.headers['X-CSRF-Token'], 'test-token'); assert.equal(options.signal, signal); assert.equal(options.credentials, 'include');
  }
});
for (const status of [400, 401, 403, 404, 409, 500, 503]) test(`DELETE preserves structured ${status} errors with no retry`, async (t) => {
  let calls = 0;
  t.mock.method(globalThis, 'fetch', async () => { calls++; return { ok: false, status, json: async () => ({ error: { code: 'SLOT_IN_USE', message: 'Protected reference.' } }) }; });
  await assert.rejects(deleteSlot(offeringId, slotId, termId), (error) => error.status === status && error.code === 'SLOT_IN_USE');
  assert.equal(calls, 1);
});
test('actual deletion workflow changes state only after success and identifies slot refresh vs offering removal', async (t) => {
  const { deleteOfferingResource, offeringAfterSlotDeletion, listAfterOfferingDeletion } = await modules(t);
  const result = { data: [offering], meta: { page: 2, pageSize: 20, total: 21, totalPages: 2 } };
  let resolve; let accepted = [];
  t.mock.method(globalThis, 'fetch', () => new Promise((done) => { resolve = done; }));
  const pending = deleteOfferingResource(offering, slotId, { csrfToken: 'test-token' }, (value) => accepted.push(value));
  assert.deepEqual(accepted, []); assert.equal(offering.slots.length, 2);
  resolve({ ok: true, status: 204 }); await pending;
  assert.deepEqual(accepted, [{ slotId }]);
  const changed = offeringAfterSlotDeletion(offering, slotId);
  assert.deepEqual(changed.slots, [offering.slots[1]]); assert.equal(offering.slots.length, 2);
  t.mock.method(globalThis, 'fetch', async () => ({ ok: true, status: 204 }));
  await deleteOfferingResource(offering, undefined, { csrfToken: 'test-token' }, (value) => accepted.push(value));
  assert.deepEqual(accepted[1], { slotId: undefined });
  assert.deepEqual(listAfterOfferingDeletion(result, offeringId), { data: [], meta: { page: 1, pageSize: 20, total: 20, totalPages: 1 } });
  assert.equal(result.data.length, 1);
});
test('failed or aborted deletion cannot invoke success or remove UI data', async (t) => {
  const { deleteOfferingResource } = await modules(t);
  t.mock.method(globalThis, 'fetch', async () => ({ ok: false, status: 409, json: async () => ({ error: { code: 'SLOT_IN_USE', message: 'Assigned.' } }) }));
  await assert.rejects(deleteOfferingResource(offering, slotId, { csrfToken: 'test-token' }, () => assert.fail()), (error) => error.status === 409);
  const controller = new AbortController(); controller.abort();
  t.mock.method(globalThis, 'fetch', async () => ({ ok: true, status: 204 }));
  await deleteOfferingResource(offering, slotId, { signal: controller.signal, csrfToken: 'test-token' }, () => assert.fail());
  assert.equal(offering.slots.length, 2);
});
test('deletion coordinator prevents duplicate submission before render and supports cancellation', async (t) => {
  const { createOfferingDeletionRequest } = await modules(t);
  const request = createOfferingDeletionRequest(); let resolve; let calls = 0; let signal; const events = [];
  const callbacks = { start: () => events.push('pending'), failure: () => events.push('error'), finish: () => events.push('finished') };
  const first = request.run((value) => { signal = value; calls++; return new Promise((done) => { resolve = done; }); }, callbacks);
  await request.run(() => { calls++; }, callbacks); assert.equal(calls, 1); assert.deepEqual(events, ['pending']);
  resolve(); await first; assert.deepEqual(events, ['pending', 'finished']);
  const second = request.run((value) => { signal = value; return new Promise((done) => { resolve = done; }); }, callbacks);
  request.cancel(); resolve(); await second; assert.equal(signal.aborted, true); assert.deepEqual(events, ['pending', 'finished', 'pending']);
});
test('deletion controls integrate in the detail view without a separate delete panel or technical IDs', async (t) => {
  const { OfferingDeleteActions, CourseOfferingDetails } = await modules(t);
  const render = (component, props) => renderToStaticMarkup(createElement(component, props));
  const actions = render(OfferingDeleteActions, { offering, busy: true,
    children: ({ onDeleteOffering, onDeleteSlot, deleteDisabled }) => createElement('div', null,
      createElement('button', { disabled: deleteDisabled, onClick: onDeleteOffering }, 'Delete Offering'),
      createElement('button', { disabled: deleteDisabled, onClick: () => onDeleteSlot(slotId) }, 'Delete Slot')),
  });
  assert.ok(actions.includes('Delete Offering'));
  assert.ok(actions.includes('Delete Slot'));
  assert.equal((actions.match(/\sdisabled=""/g) ?? []).length, 2);
  assert.ok(!actions.includes('Select slot to delete'));

  const detailedOffering = { ...offering, eligibleGroups: [], slots: offering.slots.map((slot) => ({
    ...slot, instructorIds: [], instructorNames: [], day: 1, room: 'A1', startTime: '09:00', endTime: '10:00',
    maximumCapacity: 30, assignedStudentCount: 0, remainingCapacity: 30,
  })) };
  const details = render(CourseOfferingDetails, {
    offering: detailedOffering, deleteDisabled: true, onDeleteSlot: () => {},
  });
  assert.ok(details.includes('Delete lecture group 1'));
  assert.ok(details.includes('Delete lab group 2'));
  assert.ok(details.includes('Actions'));
  assert.ok(!details.includes('Technical references'));
  assert.ok(!details.includes(offeringId));
});
