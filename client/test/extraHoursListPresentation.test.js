import test from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { createServer } from 'vite';

async function setup(t) {
  const root = fileURLToPath(new URL('../', import.meta.url));
  const row = { id: 'request-1', studentName: 'Example Student', studentNumber: '64-20000', requestingAdvisor: { name: 'Advisor' }, requestedHours: 1, totalAmountPiasters: 80000, coordinatorDecision: 'approved', requestStatus: 'cancelled', settlementStatus: 'refunded', settlementOption: 'wallet' };
  const runtime = { search: new URLSearchParams('advisorId=advisor-1&decision=approved&page=3'), rows: [row, { ...row, id: 'request-2', requestStatus: 'submitted', settlementStatus: 'awaiting_payment_choice' }], cursor: 0 };
  globalThis.__ehList = runtime;
  const vite = await createServer({ root, configFile: `${root}vite.config.js`, logLevel: 'error', server: { middlewareMode: true, hmr: false, ws: false, watch: null }, plugins: [{
    name: 'extra-hours-list-boundaries', enforce: 'pre',
    resolveId(id) { if (id === 'virtual:eh-list-hooks') return `\0${id}`; },
    load(id) { if (id === '\0virtual:eh-list-hooks') return `export const useCallback=f=>f; export const useState=initial=>[initial,()=>{'use-state'}]; export const useEffect=()=>{}; export const useLocation=()=>({state:null,pathname:'/coordinator/extra-hours',search:''}); export const useNavigate=()=>()=>{}; export const useSearchParams=()=>[globalThis.__ehList.search, value=>{const r=globalThis.__ehList;r.search=typeof value==='function'?value(r.search):new URLSearchParams(value);}];`; },
    transform(code, id) {
      if (id.endsWith('/ExtraHoursList.jsx')) return code.replace("from 'react';", "from 'virtual:eh-list-hooks';").replace("from 'react-router-dom';", "from 'virtual:eh-list-hooks';");
      if (id.endsWith('/useExtraHoursResource.js')) return `export const useExtraHoursResource=()=>{const r=globalThis.__ehList;return {loading:false,error:'',data:r.cursor++===0?{data:r.rows,meta:{page:1,pageSize:20,total:r.rows.length,totalPages:1}}:{data:{advisors:[{id:'advisor-1',name:'Advisor'}]}},retry(){}};};`;
    },
  }] });
  t.after(async () => { await vite.close(); delete globalThis.__ehList; });
  const { ExtraHoursList } = await vite.ssrLoadModule('/src/features/extra-hours/ExtraHoursList.jsx');
  const render = (role = 'coordinator') => { runtime.cursor = 0; return ExtraHoursList({ role }); };
  const html = role => renderToStaticMarkup(createElement(MemoryRouter, null, render(role)));
  function find(node, predicate) { if (!node || typeof node !== 'object') return; if (predicate(node)) return node; for (const child of [node.props?.children].flat(Infinity)) { const result = find(child, predicate); if (result) return result; } }
  return { runtime, render, html, find };
}

test('Extra Hours combined filters and search preserve one another, reset pagination and clear all criteria', async t => {
  const app = await setup(t);
  const controls = () => app.find(app.render(), node => node.type?.name === 'ExtraHoursListControls');
  controls().props.dispatch({ type: 'searchEdited', value: ' 64-20000 ' });
  assert.equal(app.runtime.search.get('studentNumber'), '64-20000');
  assert.equal(app.runtime.search.get('advisorId'), 'advisor-1');
  assert.equal(app.runtime.search.get('decision'), 'approved');
  assert.equal(app.runtime.search.has('page'), false);
  // Exercise the real page adapter used by the shared popup's Apply action.
  controls().props.dispatch({ type: 'filtersApplied', filters: {
    advisorId: 'advisor-1', decision: 'approved',
    settlementOption: '', settlementStatus: 'refunded',
  } });
  assert.equal(app.runtime.search.get('settlementStatus'), 'refunded');
  assert.equal(app.runtime.search.get('studentNumber'), '64-20000');
  assert.equal(app.runtime.search.get('advisorId'), 'advisor-1');
  assert.equal(app.runtime.search.has('scope'), false);
  controls().props.dispatch({ type: 'criteriaCleared' });
  assert.equal(app.runtime.search.toString(), '');
});

test('list actions share stable styling and role navigation; historical statuses are independently labelled and empty results are helpful', async t => {
  const app = await setup(t);
  for (const role of ['advisor', 'coordinator', 'student']) {
    const html = app.html(role);
    if (role === 'student') {
      assert.equal((html.match(/eh-view-details/g) ?? []).length, 2);
      assert.match(html, /Coordinator decision/);
      assert.match(html, /Request status/);
      assert.match(html, /Student ID/);
      assert.match(html, /Total \(EGP\)/);
      assert.match(html, /Settlement option/);
      assert.match(html, /800\.00/);
    } else {
      assert.match(html, /coordinator-extra-hours-table/);
      assert.match(html, /ceh-student-link/);
    }
    assert.match(html, new RegExp(`href="/${role}/extra-hours/request-1"`));
    assert.doesNotMatch(html, /Hours \/ total|Decision \/ request|eh-lifecycle/);
    assert.match(html, /Cancelled/);
    assert.match(html, /Refunded/);
    const header = html.match(/<header\b[^>]*>[\s\S]*?<\/header>/)?.[0];
    assert.ok(header);
    if (role === 'advisor') {
      assert.match(header, /<button[^>]*[\s\S]*New request<\/button>/);
    } else {
      assert.doesNotMatch(header, /New request/);
    }
  }
  app.runtime.rows = [];
  assert.match(app.html(), /No requests match these filters/);
  assert.match(app.html(), /Clear Filters/);
  app.runtime.search = new URLSearchParams();
  assert.match(app.html('student'), /No approved requests yet/);
  assert.match(app.html('student'), /Pending and rejected requests are not shown/);
});

test('payment presentation covers every supported settlement state without offering unimplemented payment actions', async t => {
  const root = fileURLToPath(new URL('../', import.meta.url));
  const vite = await createServer({ root, configFile: `${root}vite.config.js`, logLevel: 'error', server: { middlewareMode: true, hmr: false, ws: false, watch: null } });
  t.after(() => vite.close());
  const { PaymentStatus } = await vite.ssrLoadModule('/src/features/extra-hours/PaymentStatus.jsx');
  const render = request => renderToStaticMarkup(createElement(PaymentStatus, { request }));
  const approved = { coordinatorDecision: 'approved', requestStatus: 'submitted' };
  for (const settlementStatus of ['not_started', 'awaiting_payment_choice', 'payment_pending', 'paid', 'deferred_to_next_installment', 'failed', 'cancelled', 'refunded']) {
    const html = render({ ...approved, settlementStatus });
    assert.match(html, /Payment status/);
    assert.doesNotMatch(html, /<button|<a /);
    if (['not_started', 'awaiting_payment_choice', 'payment_pending'].includes(settlementStatus)) assert.match(html, /inactive|does not activate/);
    if (['cancelled', 'refunded'].includes(settlementStatus)) assert.match(html, /Historical approved request/);
  }
  assert.equal(render({ ...approved, coordinatorDecision: 'pending' }), '');
  const held = render({ ...approved, settlementStatus: 'paid', paymentReviewRequired: true });
  assert.match(held, /Payment requires review/);
  assert.match(held, /authorization is paused/);
  assert.doesNotMatch(held, /Payment received|eh-payment-status--settled/);
  assert.equal(render({ ...approved, coordinatorDecision: 'rejected' }), '');
  assert.match(render({ ...approved, requestStatus: 'cancelled', settlementStatus: 'paid' }), /Payment received/);
  assert.match(render({ ...approved, requestStatus: 'cancelled', settlementStatus: 'paid' }), /Historical approved request/);
});
