import test from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { setImmediate } from 'node:timers';
import { createElement as h } from 'react';
import { renderToStaticMarkup, renderToPipeableStream } from 'react-dom/server';
import { Writable } from 'node:stream';
import { createServer } from 'vite';
import { MemoryRouter } from 'react-router-dom';

const root = fileURLToPath(new URL('../', import.meta.url)), requestId = '1'.repeat(24);
const blocked = { requestId, status: 'BLOCKED', readyForConfirmation: false, approvedAmount: 600.25,
  approvedAmountPiasters: 60025, currency: 'EGP', paymentChoice: 'PAY_LATER', settlementStatus: 'PAYMENT_PENDING',
  installmentReference: null, installmentDueDate: null,
  blockingReasons: [{ code: 'INSTALLMENT_POSTING_UNAVAILABLE', message: 'Billing posting is unavailable.' }] };
let vite, Review, App;
test.before(async () => {
  vite = await createServer({ root, configFile: `${root}vite.config.js`, envDir: false, logLevel: 'error',
    server: { middlewareMode: true, hmr: false, ws: false, watch: null },
    plugins: [{ name: 'deferral-test-runtime', enforce: 'pre',
      resolveId(id) { if (id === 'virtual:deferral-hooks') return `\0${id}`; },
      load(id) { if (id === '\0virtual:deferral-hooks') return ['useState', 'useEffect'].map(name => `export const ${name}=(...args)=>globalThis.__deferralTest.${name}(...args);`).join('\n'); },
      transform(code, id) {
        if (id.endsWith('/pages/ExtraHoursDeferredPaymentPage.jsx')) return code.replace("from 'react'", "from 'virtual:deferral-hooks'");
        if (id.endsWith('/api/extraHoursDeferrals.js')) return `export const getDeferralEligibility=(...args)=>globalThis.__deferralTest.get(...args); export const confirmDeferral=()=>{throw new Error('Execution forbidden')};`;
        if (id.endsWith('/src/App.jsx')) return code.replace('    BrowserRouter,', '    MemoryRouter as BrowserRouter,')
          .replace('<BrowserRouter>', '<BrowserRouter initialEntries={[globalThis.__deferralTest.path]}>');
        if (id.endsWith('/context/AuthContext.jsx')) return `import {createElement} from 'react'; import {AuthContext} from './authContextValue.js';
          export function AuthProvider({children}) {return createElement(AuthContext.Provider,{value:{user:globalThis.__deferralTest.user,loading:false,logout(){}}},children);}`;
      },
    }],
  });
  ({ DeferredPaymentReview: Review } = await vite.ssrLoadModule('/src/pages/ExtraHoursDeferredPaymentPage.jsx'));
  ({ default: App } = await vite.ssrLoadModule('/src/App.jsx'));
});
test.after(async () => { await vite?.close(); delete globalThis.__deferralTest; });
function setup(get = async () => structuredClone(blocked)) {
  let cursor = 0;
  const states = [], effects = [], calls = [];
  globalThis.__deferralTest = {
    useState(initial) { const i = cursor++; if (!(i in states)) states[i] = initial;
      return [states[i], next => { states[i] = typeof next === 'function' ? next(states[i]) : next; }]; },
    useEffect(fn, deps) { const i = cursor++, previous = effects[i];
      if (!previous || deps.some((value, index) => value !== previous.deps[index])) {
        previous?.cleanup?.(); effects[i] = { fn, deps, pending: true };
      }
    },
    get(...args) { calls.push(args); return get(...args); },
  };
  const tree = () => { cursor = 0; return Review({ requestId }); };
  function find(node, type) {
    if (!node || typeof node !== 'object') return;
    if (node.type === type) return node;
    for (const child of [node.props?.children].flat(Infinity)) { const found = find(child, type); if (found) return found; }
  }
  return { calls, tree, html: () => renderToStaticMarkup(h(MemoryRouter, null, tree())),
    async flush() { tree(); effects.forEach(effect => { if (effect.pending) { effect.pending = false; effect.cleanup = effect.fn(); } }); await new Promise(resolve => setImmediate(resolve)); },
    refresh() { find(tree(), 'button').props.onClick(); },
    review() { find(tree(), 'input').props.onChange({ target: { checked: true } }); },
    unmount() { effects.forEach(effect => effect.cleanup?.()); },
  };
}
test('Pay Later displays approved amount, missing installment, review step and disabled submission', async () => {
  const app = setup(); assert.match(app.html(), /Loading deferral information/); await app.flush();
  const html = app.html(); assert.match(html, /Pay Later/); assert.match(html, /600\.25/); assert.match(html, /EGP/);
  assert.match(html, /Unconfirmed \/ not provided/); assert.match(html, /Billing posting is unavailable/);
  assert.match(app.html(), /type="checkbox"/);
  assert.match(app.html(), /<button[^>]*disabled=""[^>]*>Confirm deferral/);
  assert.equal(app.calls.length, 1); app.unmount();
});
test('server demo readiness cannot activate confirmation in the normal frontend runtime', async () => {
  const app = setup(async () => ({ ...blocked, status: 'READY', readyForConfirmation: true,
    demoExecutionEnabled: true, installmentAvailable: true, installmentReference: 'DEMO-FIRST', installmentDueDate: '2099-01-15' }));
  await app.flush();
  assert.match(app.html(), /<button[^>]*disabled=""[^>]*>Confirm deferral/);
  app.unmount();
});
test('refresh hides stale data and renders current state; failed refresh offers retry without a financial call', async () => {
  let count = 0;
  const app = setup(async () => {
    count++; if (count === 2) throw new Error('read failed');
    return { ...blocked, approvedAmount: count === 3 ? 800 : 600.25 };
  });
  await app.flush(); app.refresh(); assert.doesNotMatch(app.html(), /600\.25/); await app.flush();
  assert.match(app.html(), /Unable to load/); assert.doesNotMatch(app.html(), /Confirm deferral/);
  app.refresh(); await app.flush(); assert.match(app.html(), /Approved amount<\/dt><dd>800/);
  assert.equal(app.calls.length, 3); app.unmount();
});
for (const settlementStatus of ['DEFERRED_TO_NEXT_INSTALLMENT', 'FAILED', 'CANCELLED', 'PAID']) {
  test(`refresh displays recorded ${settlementStatus} without offering duplicate submission`, async () => {
    const app = setup(async () => ({ ...blocked, status: 'INELIGIBLE', settlementStatus })); await app.flush();
    assert.doesNotMatch(app.html(), /Confirm deferral/);
    assert.match(app.html(), /cannot be submitted for a new deferral/);
    if (settlementStatus === 'DEFERRED_TO_NEXT_INSTALLMENT') assert.match(app.html(), /posting cannot be verified/);
    app.unmount();
  });
}
test('Pay Now response never renders a deferral panel', async () => {
  const app = setup(async () => ({ ...blocked, paymentChoice: 'PAY_NOW', status: 'INELIGIBLE' }));
  await app.flush(); assert.doesNotMatch(app.html(), /Confirm deferral/); app.unmount();
});
test('unmount aborts obsolete reads; late response cannot populate data', async () => {
  let resolve;
  const app = setup(() => new Promise(done => { resolve = done; }));
  await app.flush(); const signal = app.calls[0][1].signal;
  app.unmount(); assert.equal(signal.aborted, true); resolve(blocked);
  await new Promise(done => setImmediate(done)); assert.doesNotMatch(app.html(), /600\.25/);
});
for (const [user, allowed] of [[null, false], [{ role: 'NORMAL_STUDENT' }, false], [{ role: 'ADVISING_STUDENT' }, true]]) {
  test(`actual deferred route authorization ${JSON.stringify(user)}`, async () => {
    setup(); Object.assign(globalThis.__deferralTest, { user, path: `/student/extra-hours/${requestId}/deferred-payment` });
    const html = await new Promise((resolve, reject) => {
      let output = '';
      const sink = new Writable({ write(chunk, _encoding, done) { output += chunk.toString(); done(); } });
      sink.on('finish', () => resolve(output)); sink.on('error', reject);
      const stream = renderToPipeableStream(h(App), { onAllReady() { stream.pipe(sink); }, onError: reject });
    });
    assert.equal(html.includes('Review deferred extra-hours payment'), allowed);
    assert.doesNotMatch(html, /Page not found/);
  });
}

for (const [user, allowed] of [[null, false], [{ role: 'NORMAL_STUDENT' }, false], [{ role: 'ADVISOR' }, false], [{ role: 'ADVISING_STUDENT' }, true]]) {
  test(`actual Extra Hours list route authorization ${JSON.stringify(user)}`, async () => {
    setup(); Object.assign(globalThis.__deferralTest, { user, path: '/student/extra-hours' });
    const html = await new Promise((resolve, reject) => {
      let output = '';
      const sink = new Writable({ write(chunk, _encoding, done) { output += chunk.toString(); done(); } });
      sink.on('finish', () => resolve(output)); sink.on('error', reject);
      const stream = renderToPipeableStream(h(App), { onAllReady() { stream.pipe(sink); }, onError: reject });
    });
    assert.equal(html.includes('My Extra-Hours Requests'), allowed);
    assert.doesNotMatch(html, /Page not found/);
  });
}

test('authoritative installment details display while execution remains disabled', async () => {
  const app = setup(async () => ({ ...blocked, installmentAvailable: true,
    installmentReference: 'TEST-PROVISIONED', installmentDueDate: '2027-02-01' }));
  await app.flush(); assert.match(app.html(), /TEST-PROVISIONED/); assert.match(app.html(), /2027-02-01/);
  assert.match(app.html(), /<button[^>]*disabled=""[^>]*>Confirm deferral/); app.unmount();
});
test('verified posted charge read-back shows outstanding amount and installment', async () => {
  const app = setup(async () => ({ ...blocked, status: 'INELIGIBLE', settlementStatus: 'DEFERRED_TO_NEXT_INSTALLMENT', postingVerified: true,
    installmentReference: 'TEST-POSTED', installmentDueDate: '2027-02-01', deferredCharge: { reference: 'TEST-CHARGE', amountPiasters: 60025 } }));
  await app.flush(); assert.match(app.html(), /Deferral recorded/); assert.match(app.html(), /TEST-CHARGE/);
  assert.match(app.html(), /600\.25/); assert.match(app.html(), /View or download deferred confirmation/); assert.doesNotMatch(app.html(), /Confirm deferral/); app.unmount();
});

for (const [user, allowed] of [[null, false], [{ role: 'NORMAL_STUDENT' }, false], [{ role: 'ADVISOR' }, false], [{ role: 'ADVISING_STUDENT' }, true]]) {
  test(`91 Pay Now route authorization ${JSON.stringify(user)}`, async () => {
    setup(); Object.assign(globalThis.__deferralTest, { user, path: `/student/extra-hours/${requestId}/pay-now` });
    const html = await new Promise((resolve, reject) => {
      let output = '';
      const sink = new Writable({ write(chunk, _encoding, done) { output += chunk.toString(); done(); } });
      sink.on('finish', () => resolve(output)); sink.on('error', reject);
      const stream = renderToPipeableStream(h(App), { onAllReady() { stream.pipe(sink); }, onError: reject });
    });
    assert.equal(html.includes('Pay approved extra hours now'), allowed); assert.doesNotMatch(html, /Page not found/);
  });
}

for (const [user, allowed] of [[null, false], [{ role: 'NORMAL_STUDENT' }, false], [{ role: 'ADVISOR' }, false], [{ role: 'ADVISING_STUDENT' }, true]]) {
  test(`94 confirmation page uses the current normal application role guard ${JSON.stringify(user)}`, async () => {
    setup(); Object.assign(globalThis.__deferralTest, { user, path: `/student/extra-hours/${requestId}/confirmation` });
    const html = await new Promise((resolve, reject) => {
      let output = '';
      const sink = new Writable({ write(chunk, _encoding, done) { output += chunk.toString(); done(); } });
      sink.on('finish', () => resolve(output)); sink.on('error', reject);
      const stream = renderToPipeableStream(h(App), { onAllReady() { stream.pipe(sink); }, onError: reject });
    });
    assert.equal(html.includes('Extra-hours settlement document'), allowed);
    assert.doesNotMatch(html, /Page not found/);
  });
}
