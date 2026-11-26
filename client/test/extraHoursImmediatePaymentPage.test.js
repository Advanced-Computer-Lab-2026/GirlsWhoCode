import test from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { createServer } from 'vite';
let vite, Review;
const initial = { requestId: '1'.repeat(24), settlementStatus: 'PAYMENT_PENDING', paymentChoice: 'PAY_NOW', amountPiasters: 80000,
  currency: 'EGP', walletBalancePiasters: 100000, walletEnabled: true, gatewayEnabled: true, gatewayConfigured: true, paymentVerified: false, attempt: null };
test.before(async () => {
  const root = fileURLToPath(new URL('../', import.meta.url));
  vite = await createServer({ root, configFile: `${root}vite.config.js`, envDir: false, logLevel: 'error',
    server: { middlewareMode: true, hmr: false, ws: false, watch: null }, plugins: [{ name: 'req91-page-boundaries', enforce: 'pre',
      resolveId(id) { if (id === 'virtual:req91-hooks') return `\0${id}`; },
      load(id) { if (id === '\0virtual:req91-hooks') return ['useState', 'useRef', 'useEffect'].map(name => `export const ${name}=(...a)=>globalThis.__req91Page.${name}(...a);`).join('\n'); },
      transform(code, id) {
        if (id.endsWith('/ExtraHoursImmediatePaymentPage.jsx')) return code.replace("from 'react'", "from 'virtual:req91-hooks'");
        if (id.endsWith('/api/extraHoursImmediatePayments.js')) return `const r=globalThis.__req91Page;export const getImmediatePayment=(...a)=>r.call('get',...a);export const payExtraHoursWallet=(...a)=>r.call('wallet',...a);export const startExtraHoursGateway=(...a)=>r.call('gateway',...a);export const reconcileExtraHoursGateway=(...a)=>r.call('reconcile',...a);export const retryExtraHoursGateway=(...a)=>r.call('retry',...a);`;
      },
    }] });
  // The runtime object must retain identity for the API boundary module.
  globalThis.__req91Page = {};
  ({ ImmediatePaymentReview: Review } = await vite.ssrLoadModule('/src/pages/ExtraHoursImmediatePaymentPage.jsx'));
});
test.after(async () => { await vite.close(); delete globalThis.__req91Page; });
function setup({ data = initial, get, pay = async () => ({}), gateway = async () => ({}), reconcile = async () => ({}), retry = async () => ({}) } = {}) {
  let cursor = 0, current = structuredClone(data);
  const states = [], refs = [], effects = [], calls = [];
  Object.assign(globalThis.__req91Page, {
    useState(value) { const i = cursor++; if (!(i in states)) states[i] = value; return [states[i], next => { states[i] = typeof next === 'function' ? next(states[i]) : next; }]; },
    useRef(value) { const i = cursor++; return refs[i] ??= { current: value }; },
    useEffect(fn, deps) { const i = cursor++, old = effects[i]; if (!old || deps.some((value, index) => value !== old.deps[index])) { old?.cleanup?.(); effects[i] = { fn, deps, pending: true }; } },
    call(kind, ...args) { calls.push({ kind, args }); return kind === 'get' ? get ? get(...args) : Promise.resolve(current) : ({ wallet: pay, gateway, reconcile, retry })[kind](...args); },
  });
  const tree = () => { cursor = 0; return Review({ requestId: initial.requestId }); };
  function find(node, predicate) { if (!node || typeof node !== 'object') return; if (predicate(node)) return node; for (const child of [node.props?.children].flat(Infinity)) { const result = find(child, predicate); if (result) return result; } }
  const textOf = node => typeof node === 'string' ? node : Array.isArray(node) ? node.map(textOf).join('') : node?.props ? textOf(node.props.children) : '';
  const button = text => find(tree(), node => node.type === 'button' && textOf(node.props.children).trim() === text);
  return { calls, tree, button, html: () => renderToStaticMarkup(createElement(MemoryRouter, null, tree())),
    setData(value) { current = value; }, choose(value) { find(tree(), node => node.type === 'input' && node.props.value === value).props.onChange(); },
    phone(value) { find(tree(), node => node.type === 'input' && node.props.type === 'tel').props.onChange({ target: { value } }); },
    async flush() { tree(); effects.forEach(effect => { if (effect.pending) { effect.pending = false; effect.cleanup = effect.fn(); } }); await new Promise(resolve => setTimeout(resolve, 0)); },
    unmount() { effects.forEach(effect => effect.cleanup?.()); },
  };
}
test('initial loading, authoritative amount and wallet balance, and safe unavailable-provider feedback', async () => {
  const app = setup({ data: { ...initial, gatewayConfigured: false, gatewayEnabled: false } });
  assert.match(app.html(), /Loading payment methods/); await app.flush();
  assert.match(app.html(), /800/); assert.match(app.html(), /1,000/); assert.equal(app.button('Choose a payment method').props.disabled, true);
  app.choose('WALLET'); assert.equal(app.button('Pay with wallet').props.disabled, false); app.choose('PAYMENT_GATEWAY');
  assert.match(app.html(), /Online checkout is currently unavailable/);
  assert.equal(app.button('Continue to Stripe').props.disabled, true); app.unmount();
});
test('insufficient funds and server-disabled wallet prevent submissions, including direct handler calls', async () => {
  for (const data of [{ ...initial, walletBalancePiasters: 79999 }, { ...initial, walletEnabled: false }]) {
    const app = setup({ data }); await app.flush(); app.choose('WALLET'); assert.equal(app.button('Pay with wallet').props.disabled, true);
    await app.button('Pay with wallet').props.onClick(); assert.equal(app.calls.filter(call => call.kind === 'wallet').length, 0); app.unmount();
  }
});
test('double clicks are suppressed and successful HTTP response alone cannot mark the request paid', async () => {
  let resolve;
  const app = setup({ pay: () => new Promise(done => { resolve = done; }) }); await app.flush(); app.choose('WALLET');
  const button = app.button('Pay with wallet'), pending = button.props.onClick(); await button.props.onClick();
  assert.equal(app.calls.filter(call => call.kind === 'wallet').length, 1); assert.match(app.html(), /Verifying wallet payment/);
  resolve({ success: true }); await pending; assert.doesNotMatch(app.html(), /PAYMENT CONFIRMED|Download receipt/);
  app.setData({ ...initial, settlementStatus: 'PAID', paymentVerified: true, payment: { paymentMethod: 'WALLET', transactionReference: 'FICTIONAL-REF', verifiedAt: '2026-11-09T12:00:00Z' } });
  await app.flush(); assert.match(app.html(), /PAYMENT CONFIRMED/); assert.match(app.html(), /Download receipt \(PDF\)/); app.unmount();
});
test('gateway creation submits no phone or amount; server-owned checkout and status survive refresh', async () => {
  const app = setup(); await app.flush(); app.choose('PAYMENT_GATEWAY');
  assert.equal(app.button('Continue to Stripe').props.disabled, false);
  await app.button('Continue to Stripe').props.onClick();
  const call = app.calls.find(call => call.kind === 'gateway'); assert.equal(call.args[0], initial.requestId); assert.ok(call.args[1].signal instanceof AbortSignal);
  app.setData({ ...initial, walletEnabled: false, attempt: { status: 'PENDING', checkoutUrl: 'https://checkout.stripe.com/c/pay/cs_test_fictional' } });
  await app.flush(); assert.match(app.html(), /Previous checkout/); assert.match(app.html(), /Continue existing checkout/);
  assert.doesNotMatch(app.html(), /<input[^>]*type="(?:password|number)"/); app.unmount();
});
test('payment integrity hold displays review instead of activation or another checkout', async () => {
  const app = setup({ data: { ...initial, paymentReviewRequired: true, walletEnabled: false, gatewayEnabled: false,
    attempt: { status: 'SUCCEEDED', reconciliationRequired: true, checkoutUrl: null } } });
  await app.flush(); assert.match(app.html(), /Payment needs review/); assert.match(app.html(), /Please don&#x27;t start another payment/);
  assert.doesNotMatch(app.html(), /PAYMENT CONFIRMED|Download receipt|Continue existing checkout/);
  assert.equal(app.button('Pay with wallet'), undefined); app.unmount();
});

for (const status of ['FAILED', 'PENDING', 'CANCELLED', 'EXPIRED', 'UNKNOWN']) test(`${status} never enables extra hours or fabricates a receipt`, async () => {
  const app = setup({ data: { ...initial, walletEnabled: false, attempt: { status, reconciliationRequired: status === 'UNKNOWN' } } });
  await app.flush(); assert.match(app.html(), status === 'PENDING' ? /Previous checkout/ : status === 'EXPIRED' ? /Checkout expired/ : status === 'UNKNOWN' ? /Payment needs review/ : /Payment not completed/); assert.doesNotMatch(app.html(), /PAYMENT CONFIRMED|Download receipt/);
  assert.equal(app.button('Pay with wallet'), undefined); await app.button(status === 'UNKNOWN' ? 'Check status again' : 'Check payment status again').props.onClick(); app.unmount();
});
test('network failure advises authoritative refresh and unmount aborts obsolete financial requests', async () => {
  let reject;
  const app = setup({ pay: () => new Promise((_resolve, failure) => { reject = failure; }) }); await app.flush(); app.choose('WALLET');
  const pending = app.button('Pay with wallet').props.onClick(); const call = app.calls.find(call => call.kind === 'wallet');
  app.unmount(); assert.equal(call.args[1].signal.aborted, true); reject(new Error('offline')); await pending;
  assert.doesNotMatch(app.html(), /PAYMENT CONFIRMED|Download receipt|We could not confirm/);
  const failed = setup({ get: async () => { throw { response: { data: { error: { message: 'Pay Now disabled.' } } } }; } });
  await failed.flush(); assert.match(failed.html(), /Pay Now disabled/); failed.unmount();
});

const disabledPayment = () => Promise.reject({ response: { data: { error: {
  code: 'PAYMENT_DISABLED', message: 'Pay Now execution requires an explicitly activated isolated local environment.',
} } } });
test('disabled execution shows a friendly GUC state, correct return links and no payment controls', async () => {
  const app = setup({ get: disabledPayment });
  await app.flush();
  const html = app.html();
  assert.match(html, /Payment currently unavailable/);
  assert.match(html, /No money has been deducted by opening this page/);
  assert.match(html, /Return to request details/);
  assert.match(html, new RegExp(`href="/student/extra-hours/${initial.requestId}"`));
  assert.doesNotMatch(html, /isolated|environment|PAYMENT_DISABLED|<fieldset|type="radio"|Pay with wallet|Continue to Stripe|Continue existing checkout/);
  assert.deepEqual(app.calls.map(call => call.kind), ['get']);
  app.unmount();
});
test('disabled refresh preserves previously loaded amount without presenting stale payment actions', async () => {
  let disabled = false;
  const app = setup({ get: () => disabled ? disabledPayment() : Promise.resolve(initial) });
  await app.flush();
  disabled = true;
  app.button('Refresh payment details').props.onClick();
  await app.flush();
  assert.match(app.html(), /Payment currently unavailable/);
  assert.match(app.html(), /Approved amount/);
  assert.match(app.html(), /800/);
  assert.match(app.html(), /Previously loaded details/);
  assert.equal(app.button('Pay with wallet'), undefined);
  assert.deepEqual(app.calls.map(call => call.kind), ['get', 'get']);
  app.unmount();
});


test('refreshing payment details blocks submissions using the previous quote', async () => {
  const app = setup(); await app.flush(); app.choose('WALLET');
  assert.equal(app.button('Pay with wallet').props.disabled, false);
  app.button('Refresh payment details').props.onClick();
  assert.equal(app.button('Pay with wallet').props.disabled, true);
  await app.button('Pay with wallet').props.onClick();
  assert.equal(app.calls.filter(call => call.kind === 'wallet').length, 0);
  app.setData({ ...initial, walletEnabled: false });
  await app.flush(); assert.equal(app.button('Pay with wallet').props.disabled, true);
  app.unmount();
});

test('wallet remains protected after an uncertain result and can refresh without another charge', async () => {
  const app = setup({ pay: async () => { throw new Error('offline'); } });
  await app.flush(); app.choose('WALLET');
  await app.button('Pay with wallet').props.onClick(); await app.flush();
  assert.match(app.html(), /We could not confirm your wallet payment/);
  assert.equal(app.button('Verifying wallet payment…').props.disabled, true);
  await app.button('Verifying wallet payment…').props.onClick();
  app.button('Refresh payment details').props.onClick(); await app.flush();
  assert.equal(app.calls.filter(call => call.kind === 'wallet').length, 1);
  assert.doesNotMatch(app.html(), /PAYMENT CONFIRMED|Download receipt/);
  app.unmount();
});

test('insufficient wallet balance also blocks payment after a closed Stripe attempt', async () => {
  const app = setup({ data: { ...initial, walletBalancePiasters: 1, attempt: { status: 'EXPIRED', canRetry: true } } });
  await app.flush(); app.choose('WALLET');
  assert.equal(app.button('Pay with wallet').props.disabled, true);
  await app.button('Pay with wallet').props.onClick();
  assert.equal(app.calls.filter(call => call.kind === 'wallet').length, 0);
  app.unmount();
});
