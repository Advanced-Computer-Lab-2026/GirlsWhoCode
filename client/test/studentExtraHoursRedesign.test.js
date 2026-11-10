import test from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter, createMemoryRouter, RouterProvider } from 'react-router-dom';
import { createServer } from 'vite';

const item = { requestId: '1'.repeat(24), term: '2026/2027 WINTER', requestedHours: 1, approvedAmount: 800, requestStatus: 'SUBMITTED', coordinatorDecision: 'APPROVED', settlementStatus: 'AWAITING_PAYMENT_CHOICE', choiceAvailable: true, courses: [], explanation: 'Internal requirement 113 test fixture note' };
async function setup(t) {
  const root = fileURLToPath(new URL('../', import.meta.url));
  let cursor = 0;
  const states = [], effects = [];
  const runtime = {
    calls: [],
    useState(initial) { const i = cursor++; if (!(i in states)) states[i] = initial; return [states[i], value => { states[i] = typeof value === 'function' ? value(states[i]) : value; }]; },
    useEffect(fn, deps) { const i = cursor++; if (!effects[i] || deps.some((value, n) => value !== effects[i].deps[n])) { effects[i]?.cleanup?.(); effects[i] = { fn, deps, pending: true }; } },
    get(options) { return new Promise((resolve, reject) => runtime.calls.push({ options, resolve, reject })); },
  };
  globalThis.__studentExtraRedesign = runtime;
  const vite = await createServer({ root, configFile: `${root}vite.config.js`, logLevel: 'error', server: { middlewareMode: true, hmr: false, ws: false, watch: null }, plugins: [{
    name: 'student-redesign-mock-boundaries', enforce: 'pre',
    resolveId(id) { if (id === 'virtual:student-redesign-hooks') return `\0${id}`; },
    load(id) { if (id === '\0virtual:student-redesign-hooks') return `export const useState=(...a)=>globalThis.__studentExtraRedesign.useState(...a);export const useEffect=(...a)=>globalThis.__studentExtraRedesign.useEffect(...a);`; },
    transform(code, id) {
      if (id.endsWith('/pages/StudentExtraHoursPage.jsx')) return code.replace("from 'react';", "from 'virtual:student-redesign-hooks';");
      if (id.endsWith('/api/studentExtraHours.js')) return `export const getStudentExtraHours=(options)=>globalThis.__studentExtraRedesign.get(options);`;
    },
  }] });
  t.after(async () => { effects.forEach(effect => effect?.cleanup?.()); await vite.close(); delete globalThis.__studentExtraRedesign; });
  const { default: Page, ExtraHoursRequestList } = await vite.ssrLoadModule('/src/pages/StudentExtraHoursPage.jsx');
  const { StudentExtraHoursDetails } = await vite.ssrLoadModule('/src/features/extra-hours/StudentExtraHoursDetails.jsx');
  const render = () => { cursor = 0; return Page(); };
  const html = tree => renderToStaticMarkup(h(MemoryRouter, null, tree));
  const flush = () => effects.forEach(effect => { if (effect?.pending) { effect.cleanup = effect.fn(); effect.pending = false; } });
  const settle = async () => { await Promise.resolve(); await Promise.resolve(); };
  function find(node, predicate) { if (!node || typeof node !== 'object') return; if (predicate(node)) return node; for (const child of [node.props?.children].flat(Infinity)) { const found = find(child, predicate); if (found) return found; } }
  return { runtime, render, html, flush, settle, find, List: ExtraHoursRequestList, Details: StudentExtraHoursDetails };
}

test('student page keeps real pagination, refresh/error retry and obsolete-request cancellation intact', async t => {
  const app = await setup(t);
  assert.match(app.html(app.render()), /My Extra-Hours Requests/);
  assert.match(app.html(app.render()), /Loading your extra-hours requests/);
  app.flush();
  app.runtime.calls[0].resolve({ items: [item], pageSize: 20, total: 21 }); await app.settle();
  let tree = app.render();
  assert.equal(app.find(tree, n => n.props?.children === 'Previous').props.disabled, true);
  assert.equal(app.find(tree, n => n.props?.children === 'Next').props.disabled, false);
  app.find(tree, n => n.props?.children === 'Next').props.onClick();
  assert.match(app.html(app.render()), /Loading your extra-hours requests/);
  app.flush();
  assert.equal(app.runtime.calls[0].options.signal.aborted, true);
  assert.equal(app.runtime.calls[1].options.page, 2);
  app.runtime.calls[1].resolve({ items: [item], pageSize: 20, total: 21 }); await app.settle();
  tree = app.render();
  assert.match(app.html(tree), /Page 2 of 2/);
  assert.equal(app.find(tree, n => n.props?.children === 'Previous').props.disabled, false);
  assert.equal(app.find(tree, n => n.props?.children === 'Next').props.disabled, true);
  app.find(tree, n => n.props?.children === 'Previous').props.onClick(); app.render(); app.flush();
  app.runtime.calls[2].reject({ response: { data: { error: { message: 'Please sign in again.' } } } }); await app.settle();
  tree = app.render();
  assert.match(app.html(tree), /Please sign in again/);
  app.find(tree, n => n.props?.children === 'Try again').props.onClick(); app.render(); app.flush();
  assert.equal(app.runtime.calls[3].options.page, 1);
  app.runtime.calls[3].resolve({ items: [], pageSize: 20, total: 0 }); await app.settle();
  assert.match(app.html(app.render()), /No extra-hours requests yet/);
});

test('student cards preserve server-authorized payment routes, hide fixture commentary and expose human-readable terms', async t => {
  const app = await setup(t);
  const html = overrides => app.html(h(app.List, { items: [{ ...item, ...overrides }] }));
  const current = html({});
  assert.match(current, /Winter 2026\/2027/);
  assert.match(current, /EGP[^<]*800/);
  assert.doesNotMatch(current, new RegExp(`<h2[^>]*>[^<]*${item.requestId}`));
  assert.doesNotMatch(current, /Internal requirement|fixture note/);
  assert.match(current, /View Request Details/);
  assert.match(current, /Choose Pay Now \/ Pay Later/);
  assert.match(current, /href="\/student\/extra-hours\/111111111111111111111111\/payment-choice"/);
  assert.doesNotMatch(html({ choiceAvailable: false }), /payment-choice/);
  for (const settlementStatus of ['CANCELLED', 'REFUNDED', 'FAILED', 'PAID']) assert.doesNotMatch(html({ settlementStatus, deferralReviewAvailable: true }), /payment-choice|deferred-payment/);
  for (const requestStatus of ['CANCELLED', 'WITHDRAWN']) assert.doesNotMatch(html({ requestStatus, deferralReviewAvailable: true }), /payment-choice|deferred-payment/);
  for (const coordinatorDecision of ['PENDING', 'REJECTED']) {
    const inactive = html({ coordinatorDecision, deferralReviewAvailable: true });
    assert.doesNotMatch(inactive, /payment-choice|deferred-payment/);
    assert.match(inactive, /disabled=""[^>]*>View Request Details/);
  }
  assert.match(html({ choiceAvailable: false, deferralReviewAvailable: true, paymentChoice: 'PAY_LATER', settlementStatus: 'PAYMENT_PENDING' }), /Review Pay Later installment/);
});

test('student details hide only known fixture annotations, preserve real comments and show historical statuses without payment actions', async t => {
  const app = await setup(t);
  const request = { id: item.requestId, studentName: 'Student', studentNumber: '64-20000', requestingAdvisor: { name: 'Advisor' }, termLabel: item.term, requestStatus: 'cancelled', coordinatorDecision: 'approved', settlementStatus: 'refunded', requestedHours: 1, requestedCourses: [], totalAmountPiasters: 80000, approvedAmountPiasters: 80000, responseNote: 'Fictional approved two-hour evaluation charge.' };
  const html = responseNote => app.html(h(app.Details, { resource: { data: { data: { ...request, responseNote } }, retry() {}, loading: false } }));
  const historical = html(request.responseNote);
  assert.match(historical, /Extra-Hours Request Details/);
  assert.match(historical, /Back to My Extra-Hours Requests/);
  assert.match(historical, /Cancelled/); assert.match(historical, /Refunded/); assert.match(historical, /No payment action is available/);
  assert.doesNotMatch(historical, /Fictional approved|Choose payment option/);
  assert.match(html('Approved for the remaining course.'), /Approved for the remaining course/);
});

test('rendered card details action resolves through the existing student request route', async t => {
  const app = await setup(t);
  const path = `/student/extra-hours/${item.requestId}`;
  const router = createMemoryRouter([{ path: '/student/extra-hours', element: h(app.List, { items: [item] }) }, { path: '/student/extra-hours/:requestId', element: h('h1', null, 'Request details destination') }], { initialEntries: ['/student/extra-hours'] });
  t.after(() => router.dispose());
  const html = renderToStaticMarkup(h(RouterProvider, { router }));
  assert.match(html, new RegExp(`href="${path}"`));
  await router.navigate(path);
  assert.match(renderToStaticMarkup(h(RouterProvider, { router })), /Request details destination/);
});
