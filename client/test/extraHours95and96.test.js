import test from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { createServer } from 'vite';

async function setup(t) {
  let cursor = 0;
  const states = [], refs = [], cleanups = [];
  const runtime = { calls: [], saved: 0,
    useState(initial) { const i = cursor++; if (!(i in states)) states[i] = initial; return [states[i], value => { states[i] = value; }]; },
    useRef(initial) { const i = cursor++; return refs[i] ??= { current: initial }; },
    useEffect(fn) { if (!cleanups.length) cleanups.push(fn()); },
    withdraw(...args) { return new Promise((resolve, reject) => runtime.calls.push({ args, resolve, reject })); },
  };
  globalThis.__eh9596 = runtime;
  const root = fileURLToPath(new URL('../', import.meta.url));
  const vite = await createServer({ root, configFile: `${root}vite.config.js`, logLevel: 'error', server: { middlewareMode: true, hmr: false, ws: false, watch: null }, plugins: [{
    name: 'eh9596-boundaries', enforce: 'pre',
    resolveId(id) { if (id === 'virtual:eh9596') return `\0${id}`; },
    load(id) { if (id === '\0virtual:eh9596') return `const r=globalThis.__eh9596; export const useState=(...a)=>r.useState(...a); export const useRef=(...a)=>r.useRef(...a); export const useEffect=(...a)=>r.useEffect(...a);`; },
    transform(code, id) {
      if (id.endsWith('/ExtraHoursWithdrawal.jsx')) return code.replace("from 'react';", "from 'virtual:eh9596';");
      if (id.endsWith('/api/extraHours.js')) return `export const withdrawExtraHours=(...a)=>globalThis.__eh9596.withdraw(...a); export const getExtraHoursHistory=()=>{};`;
    },
  }] });
  t.after(async () => { cleanups.forEach(fn => fn?.()); await vite.close(); delete globalThis.__eh9596; });
  const withdrawal = await vite.ssrLoadModule('/src/features/extra-hours/ExtraHoursWithdrawal.jsx');
  const history = await vite.ssrLoadModule('/src/features/extra-hours/ExtraHoursHistory.jsx');
  const cards = await vite.ssrLoadModule('/src/features/extra-hours/StudentExtraHoursCards.jsx');
  return { runtime, withdrawal, history, cards,
    render(props) { cursor = 0; return withdrawal.ExtraHoursWithdrawal(props); },
    html(tree) { return renderToStaticMarkup(h(MemoryRouter, null, tree)); },
    unmount() { cleanups.forEach(fn => fn?.()); },
  };
}
function find(node, text) {
  if (!node || typeof node !== 'object') return;
  if (node.props?.children === text && typeof node.props?.onClick === 'function') return node;
  for (const child of [node.props?.children].flat(Infinity)) { const found = find(child, text); if (found) return found; }
}
const request = { id: 'a'.repeat(24), updatedAt: '2026-11-12T12:00:00.000Z', requestStatus: 'submitted', coordinatorDecision: 'pending', settlementStatus: 'not_started', history: [] };

test('95 renders current decision, all required settlements, dated notes, empty legacy history and escaped text', async t => {
  const app = await setup(t);
  for (const status of ['awaiting_payment_choice', 'paid', 'deferred_to_next_installment', 'failed', 'cancelled', 'refunded']) {
    const html = app.html(h(app.history.ExtraHoursHistory, { request: { ...request, settlementStatus: status,
      history: [{ eventType: 'coordinator_decision', value: 'rejected', changedAt: request.updatedAt, note: '<script>unsafe</script>' }, { eventType: 'settlement_status', value: status, changedAt: request.updatedAt, note: 'Recorded status' }] } }));
    assert.match(html, /Status and decision history/); assert.match(html, /Coordinator decision/);
    assert.match(html, /Cairo time/); assert.match(html, /Rejected/);
    assert.ok(html.includes(status.replaceAll('_', ' ').replace(/^./, c => c.toUpperCase())));
    assert.ok(html.includes('&lt;script&gt;unsafe&lt;/script&gt;')); assert.ok(!html.includes('<script>'));
  }
  assert.match(app.html(h(app.history.ExtraHoursHistory, { request })), /No recorded history is available/);
});

test('95 every own student card links history, including pending/rejected/withdrawn; payment remains restricted', async t => {
  const app = await setup(t);
  for (const decision of ['PENDING', 'REJECTED', 'APPROVED']) {
    const html = app.html(h(app.cards.StudentExtraHoursCards, { items: [{ requestId: request.id, coordinatorDecision: decision,
      requestStatus: 'WITHDRAWN', requestedHours: 1, settlementStatus: 'NOT_STARTED' }] }));
    assert.ok(html.includes(`/student/extra-hours/${request.id}/history`));
    assert.ok(!html.includes('/payment-choice'));
  }
});

test('96 withdrawal requires confirmation, sends version once, disables while pending and refreshes on success', async t => {
  const app = await setup(t); const props = { request, onSaved() { app.runtime.saved++; } };
  find(app.render(props), 'Withdraw request').props.onClick();
  let tree = app.render(props);
  assert.equal(app.runtime.calls.length, 0);
  assert.match(app.html(tree), /Withdraw this extra-hours request/);
  const button = find(tree, 'Confirm withdrawal'); const pending = button.props.onClick();
  button.props.onClick(); assert.equal(app.runtime.calls.length, 1);
  assert.equal(app.runtime.calls[0].args[0], request.id);
  assert.deepEqual(app.runtime.calls[0].args[1], { expectedUpdatedAt: request.updatedAt });
  assert.equal(find(app.render(props), 'Withdrawing…').props.disabled, true);
  app.runtime.calls[0].resolve({ data: { requestStatus: 'withdrawn' } }); await pending;
  assert.equal(app.runtime.saved, 1);
});

test('96 conflict is shown without success; keeping request makes no call; unmount aborts in-flight operation', async t => {
  const app = await setup(t); const props = { request, onSaved() { app.runtime.saved++; } };
  find(app.render(props), 'Withdraw request').props.onClick();
  find(app.render(props), 'Keep request').props.onClick();
  assert.equal(app.runtime.calls.length, 0);
  find(app.render(props), 'Withdraw request').props.onClick();
  const pending = find(app.render(props), 'Confirm withdrawal').props.onClick();
  app.runtime.calls[0].reject({ response: { data: { error: { message: 'The request changed.' } } } }); await pending;
  assert.match(app.html(app.render(props)), /The request changed.*Refresh the request/);
  assert.equal(app.runtime.saved, 0);
  const retry = find(app.render(props), 'Confirm withdrawal').props.onClick(); app.unmount();
  assert.equal(app.runtime.calls[1].args[2].signal.aborted, true);
  app.runtime.calls[1].resolve({}); await retry; assert.equal(app.runtime.saved, 0);
});

test('96 controls stay hidden for decided, settled, held or inactive requests', async t => {
  const app = await setup(t);
  for (const patch of [{ coordinatorDecision: 'approved' }, { coordinatorDecision: 'rejected' }, { requestStatus: 'withdrawn' },
    { requestStatus: 'cancelled' }, { paymentChoice: 'pay_now' }, { settlementOption: 'wallet' }, { paymentReviewRequired: true },
    ...['paid', 'deferred_to_next_installment', 'failed', 'cancelled', 'refunded', 'payment_pending'].map(settlementStatus => ({ settlementStatus }))]) {
    assert.equal(app.render({ request: { ...request, ...patch }, onSaved() {} }), null);
  }
});
