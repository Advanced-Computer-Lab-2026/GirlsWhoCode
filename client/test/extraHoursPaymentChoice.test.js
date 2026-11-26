import test from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { readFile } from 'node:fs/promises';
import { setImmediate } from 'node:timers';
import { createElement as h } from 'react';
import { renderToStaticMarkup, renderToPipeableStream } from 'react-dom/server';
import { Writable } from 'node:stream';
import { createServer } from 'vite';
import { MemoryRouter } from 'react-router-dom';

const root = fileURLToPath(new URL('../', import.meta.url));
const requestId = '1'.repeat(24);
const initial = { requestId, approvedTotalCost: 600, settlementStatus: 'AWAITING_PAYMENT_CHOICE', paymentChoice: null, paymentChoiceConfirmedAt: null };
const saved = choice => ({ ...initial, paymentChoice: choice, paymentChoiceConfirmedAt: '2026-11-07T10:00:00Z', settlementStatus: 'PAYMENT_PENDING' });
let vite, Form, App;

test.before(async () => {
  vite = await createServer({ root, configFile: `${root}vite.config.js`, logLevel: 'error',
    server: { middlewareMode: true, hmr: false, ws: false, watch: null },
    plugins: [{ name: 'payment-choice-test-runtime', enforce: 'pre',
      resolveId(id) { if (id === 'virtual:payment-hooks') return `\0${id}`; },
      load(id) {
        if (id === '\0virtual:payment-hooks') return ['useState', 'useEffect', 'useRef'].map(name => `export const ${name}=(...args)=>globalThis.__paymentChoiceTest.${name}(...args);`).join('\n');
      },
      transform(code, id) {
        // Exercise the actual App route tree and guards with an in-memory URL
        // and a controlled authentication context, without browser globals.
        if (id.endsWith('/src/App.jsx')) return code
          .replace('    BrowserRouter,', '    MemoryRouter as BrowserRouter,')
          .replace('<BrowserRouter>', '<BrowserRouter initialEntries={[globalThis.__paymentChoiceTest.path]}>');
        if (id.endsWith('/context/AuthContext.jsx')) return `
          import { createElement } from 'react';
          import { AuthContext } from './authContextValue.js';
          export function AuthProvider({children}) {
            return createElement(AuthContext.Provider, {value: {
              user: globalThis.__paymentChoiceTest.user, loading: false,
              logout() {},
            }}, children);
          }`;
        if (id.endsWith('/pages/ExtraHoursPaymentChoicePage.jsx')) return code.replace("from 'react'", "from 'virtual:payment-hooks'");
        if (id.endsWith('/api/extraHoursPayments.js')) return `export const getPaymentChoice=(...args)=>globalThis.__paymentChoiceTest.get(...args);export const confirmPaymentChoice=(...args)=>globalThis.__paymentChoiceTest.confirm(...args);`;
      },
    }],
  });
  ({ PaymentChoiceForm: Form } = await vite.ssrLoadModule('/src/pages/ExtraHoursPaymentChoicePage.jsx'));
  ({ default: App } = await vite.ssrLoadModule('/src/App.jsx'));
});
test.after(async () => { await vite?.close(); delete globalThis.__paymentChoiceTest; });

function setup({ get = async () => ({ ...initial }), confirm = async (_id, choice) => saved(choice) } = {}) {
  let cursor = 0;
  const states = [], refs = [], effects = [], calls = [];
  const runtime = {
    useState(value) { const i = cursor++; if (!(i in states)) states[i] = value; return [states[i], next => { states[i] = next; }]; },
    useRef(value) { const i = cursor++; return refs[i] ??= { current: value }; },
    useEffect(fn) { const i = cursor++; if (!effects[i]) effects[i] = { fn }; },
    get(...args) { calls.push(['GET', ...args]); return get(...args); },
    confirm(...args) { calls.push(['POST', ...args]); return confirm(...args); },
  };
  globalThis.__paymentChoiceTest = runtime;
  const tree = () => { cursor = 0; return Form({ requestId }); };
  function find(node, predicate) {
    if (!node || typeof node !== 'object') return;
    if (predicate(node)) return node;
    for (const child of [node.props?.children].flat(Infinity)) { const found = find(child, predicate); if (found) return found; }
  }
  return {
    calls, tree,
    html: () => renderToStaticMarkup(h(MemoryRouter, null, tree())),
    async mount() { tree(); effects.forEach(effect => { effect.cleanup = effect.fn(); }); await new Promise(resolve => setImmediate(resolve)); },
    choose(choice) { find(tree(), node => node.type === 'input' && node.props.value === choice).props.onChange(); },
    submit() { return find(tree(), node => node.type === 'form').props.onSubmit({ preventDefault() {} }); },
    button: () => find(tree(), node => node.type === 'button'),
    unmount() { effects.forEach(effect => effect.cleanup?.()); },
  };
}

for (const choice of ['PAY_NOW', 'PAY_LATER']) {
  test(`${choice} requires selection and explicit confirmation; new visits retain fresh controls`, async () => {
    const app = setup();
    assert.match(app.html(), /Loading payment timing/);
    await app.mount();
    assert.match(app.html(), /Pay now/i);
    assert.match(app.html(), /Pay with next installment/);
    assert.match(app.html(), /Choose when to pay/);
    assert.equal(app.button().props.disabled, true);
    await app.submit();
    assert.equal(app.calls.length, 1);
    app.choose(choice);
    assert.equal(app.button().props.disabled, false);
    assert.equal(app.calls.length, 1);
    await app.submit();
    assert.equal(app.calls.length, 2);
    assert.deepEqual(app.calls[1].slice(0, 3), ['POST', requestId, choice]);
    assert.equal(app.calls[1][3].signal.aborted, false);
    assert.match(app.html(), /Choose when to pay/);
    assert.equal(app.button().props.disabled, false);
    app.unmount();
  });
}

test('double submission while saving sends one POST and shows progress', async () => {
  let resolve;
  const app = setup({ confirm: () => new Promise(done => { resolve = done; }) });
  await app.mount();
  app.choose('PAY_NOW');
  const pending = app.submit();
  assert.match(app.html(), /Checking and saving/);
  assert.equal(app.button().props.disabled, true);
  await app.submit();
  assert.equal(app.calls.filter(call => call[0] === 'POST').length, 1);
  resolve(saved('PAY_NOW'));
  await pending;
  app.unmount();
});

test('previously saved choice does not auto-select payment timing', async () => {
  const app = setup({ get: async () => saved('PAY_LATER') });
  await app.mount();
  assert.match(app.html(), /Choose when to pay/);
  assert.equal(app.button().props.disabled, true);
  assert.equal(app.calls.length, 1);
  app.unmount();
});

for (const status of [401, 403, 404, 409]) {
  test(`unavailable request HTTP ${status} renders an error without choices`, async () => {
    const app = setup({ get: async () => { throw { response: { status, data: { error: { message: 'Request unavailable or not approved.' } } } }; } });
    await app.mount();
    assert.match(app.html(), /role="alert"/);
    assert.match(app.html(), /Request unavailable or not approved/);
    assert.equal(app.button(), undefined);
    assert.equal(app.calls.length, 1);
    app.unmount();
  });
}

test('failed save preserves selection and allows safe same-choice retry', async () => {
  let attempts = 0;
  const app = setup({ confirm: async (_id, choice) => { if (++attempts === 1) throw new Error('Network'); return saved(choice); } });
  await app.mount();
  app.choose('PAY_NOW');
  await app.submit();
  assert.match(app.html(), /Check whether another payment is still pending/);
  assert.equal(app.button().props.disabled, false);
  await app.submit();
  assert.match(app.html(), /Choose when to pay/);
  assert.deepEqual(app.calls.filter(call => call[0] === 'POST').map(call => call[2]), ['PAY_NOW', 'PAY_NOW']);
  app.unmount();
});

test('409 reloads choice state without locking the timing controls', async () => {
  let gets = 0;
  const app = setup({ get: async () => ++gets === 1 ? { ...initial } : saved('PAY_LATER'),
    confirm: async () => { throw { response: { status: 409, data: { error: { message: 'A different payment choice has already been confirmed.' } } } }; } });
  await app.mount();
  app.choose('PAY_NOW');
  await app.submit();
  assert.match(app.html(), /Choose when to pay/);
  assert.equal(app.button().props.disabled, true);
  assert.deepEqual(app.calls.map(call => call[0]), ['GET', 'POST', 'GET']);
  app.unmount();
});

test('409 followed by withdrawn request removes confirmation controls', async () => {
  let gets = 0;
  const app = setup({ get: async () => { if (++gets > 1) throw new Error('Withdrawn'); return { ...initial }; },
    confirm: async () => { throw { response: { status: 409 } }; } });
  await app.mount();
  app.choose('PAY_LATER');
  await app.submit();
  assert.equal(app.button(), undefined);
  assert.match(app.html(), /role="alert"/);
  app.unmount();
});

test('unmount aborts request; late load cannot populate the old page', async () => {
  let resolve;
  const app = setup({ get: () => new Promise(done => { resolve = done; }) });
  await app.mount();
  app.unmount();
  assert.equal(app.calls[0][2].signal.aborted, true);
  resolve({ ...initial });
  await new Promise(done => setImmediate(done));
  assert.doesNotMatch(app.html(), /Approved cost/);
});

async function renderPaymentRoute(user) {
  setup();
  globalThis.__paymentChoiceTest.user = user;
  globalThis.__paymentChoiceTest.path = `/student/extra-hours/${requestId}/payment-choice`;
  return new Promise((resolve, reject) => {
    let html = '';
    const destination = new Writable({
      write(chunk, _encoding, done) { html += chunk.toString(); done(); },
    });
    destination.on('finish', () => resolve(html));
    destination.on('error', reject);
    const stream = renderToPipeableStream(h(App), {
      onAllReady() { stream.pipe(destination); },
      onError: reject,
    });
  });
}

test('actual payment route denies anonymous access', async () => {
  const html = await renderPaymentRoute(null);
  // AppLayout redirects anonymous users through the real Navigate component;
  // server rendering emits no protected content for that redirect.
  assert.doesNotMatch(html, /Extra-hours payment choice|Payment timing|Confirm choice/);
  assert.doesNotMatch(html, /Page not found|Loading page/);
});

test('actual payment route denies authenticated Normal Students', async () => {
  const html = await renderPaymentRoute({ role: 'NORMAL_STUDENT', fullName: 'Test student' });
  assert.match(html, /Access Denied/);
  assert.doesNotMatch(html, /Extra-hours payment choice|Payment timing|Confirm choice/);
});

test('actual payment route allows authenticated Advising Students', async () => {
  const html = await renderPaymentRoute({ role: 'ADVISING_STUDENT', fullName: 'Test student' });
  assert.match(html, /Extra-hours payment choice/);
  assert.match(html, /Loading payment timing/);
  assert.doesNotMatch(html, /Access Denied|Page not found/);
});

test('only choice endpoint is exposed in API module', async () => {
  const api = await readFile(new URL('../src/api/extraHoursPayments.js', import.meta.url), 'utf8');
  assert.match(api, /api\.post\(.*\/choice`, \{ choice \}, \{ signal \}\)/);
  assert.doesNotMatch(api, /wallet|gateway|checkout|deferred|notifications|activation/i);
});


test('a previously chosen Pay Later request can select Pay Now during a new visit', async () => {
  const app = setup({ get: async () => saved('PAY_LATER') });
  await app.mount();
  assert.equal(app.button().props.disabled, true);
  app.choose('PAY_NOW');
  await app.submit();
  assert.deepEqual(app.calls.filter(call => call[0] === 'POST').map(call => call[2]), ['PAY_NOW']);
  app.unmount();
});
