import test from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';

const root = fileURLToPath(new URL('../', import.meta.url));
let vite, Eligibility;
test.before(async () => {
  vite = await createServer({ root, configFile: `${root}vite.config.js`, envDir: false, logLevel: 'error',
    server: { middlewareMode: true, hmr: false, ws: false, watch: null },
    plugins: [{ name: 'eligibility-resource-fixture', enforce: 'pre', transform(_code, id) {
      if (id.endsWith('/extra-hours/useExtraHoursResource.js')) return `export function useExtraHoursResource(loader) {
        globalThis.__eligibilityLoader = loader;
        return globalThis.__eligibilityResource;
      }`;
      if (id.endsWith('/api/extraHoursPayments.js')) return `export const getPaymentEligibility = (...args) => globalThis.__eligibilityGet(...args);`;
      if (id.endsWith('/api/wallets.js')) return `export const getMyWallet = (...args) => globalThis.__eligibilityWallet(...args);`;
      if (id.endsWith('/api/extraHours.js')) return `export const getExtraHours = (...args) => globalThis.__eligibilityRequest(...args);`;
    } }],
  });
  ({ default: Eligibility } = await vite.ssrLoadModule('/src/features/extra-hours-payment/ImmediatePaymentEligibility.jsx'));
});
test.after(async () => {
  await vite?.close();
  for (const key of ['__eligibilityResource', '__eligibilityLoader', '__eligibilityGet', '__eligibilityWallet', '__eligibilityRequest']) delete globalThis[key];
});
function render(resource) {
  globalThis.__eligibilityResource = { retry() {}, ...resource };
  return renderToStaticMarkup(h(Eligibility, { requestId: '1'.repeat(24) }));
}
test('only server-confirmed blocked eligibility displays the disabled payment panel', () => {
  const html = render({ data: { data: { status: 'BLOCKED', approvedAmount: 712.25, currency: null, blockingReasons: [] } } });
  assert.match(html, /712\.25/);
  assert.match(html, /Payment is not yet available/);
  assert.equal([...html.matchAll(/<button[^>]*disabled=""[^>]*>Pay with/g)].length, 2);
  for (const status of ['INELIGIBLE', 'READY', undefined]) {
    assert.doesNotMatch(render({ data: { data: { status, approvedAmount: 999 } } }), /Pay with|999/);
  }
});
test('loading and failed refreshes hide the payment panel and old amounts', () => {
  const stale = { data: { status: 'BLOCKED', approvedAmount: 999 } };
  assert.match(render({ loading: true, data: stale }), /Checking immediate-payment/);
  const failed = render({ error: 'Access denied', data: stale });
  assert.match(failed, /role="alert"/);
  assert.doesNotMatch(failed, /Pay with|999/);
});
test('loader forwards request identity and abort signal to the read-only API', async () => {
  const signal = new AbortController().signal;
  const response = { status: 'BLOCKED', approvedAmount: 600 };
  globalThis.__eligibilityGet = async (id, options) => {
    assert.equal(id, '1'.repeat(24));
    assert.equal(options.signal, signal);
    return response;
  };
  globalThis.__eligibilityWallet = async options => { assert.equal(options.signal, signal); return { data: { balance: 800, currency: 'EGP' } }; };
  globalThis.__eligibilityRequest = async (id, options) => { assert.equal(id, '1'.repeat(24)); assert.equal(options.signal, signal); return { data: null }; };
  render({ loading: true });
  assert.deepEqual(await globalThis.__eligibilityLoader(signal), { data: response, request: null, wallet: { balance: 800, currency: 'EGP' }, walletError: '' });
});

test('wallet loading failure preserves approved amount and authoritative status', async () => {
  globalThis.__eligibilityGet = async () => ({ status: 'BLOCKED', approvedAmount: 600, currency: 'EGP' });
  globalThis.__eligibilityRequest = async () => ({ data: { coordinatorDecision: 'approved', requestStatus: 'submitted', settlementStatus: 'payment_pending' } });
  globalThis.__eligibilityWallet = async () => { throw new Error('unavailable'); };
  render({ loading: true });
  const data = await globalThis.__eligibilityLoader(new AbortController().signal);
  const html = render({ data });
  assert.match(html, /Wallet balance could not be loaded/);
  assert.match(html, /600/); assert.match(html, /Payment confirmation is pending/);
});
test('refreshed settled/failed/cancelled outcomes hide payment controls and show server status', () => {
  for (const [settlementStatus, message] of [['paid', 'Payment received'], ['failed', 'Payment failed'], ['cancelled', 'Settlement was cancelled']]) {
    const html = render({ data: { data: { status: 'INELIGIBLE' }, request: {
      requestStatus: 'submitted', coordinatorDecision: 'approved', settlementStatus,
    } } });
    assert.ok(html.includes(message)); assert.doesNotMatch(html, /Pay with Wallet/);
  }
});
test('wallet balance and matching currency explain sufficiency without enabling payment', () => {
  for (const balance of [500, 600]) {
    const html = render({ data: { data: { status: 'BLOCKED', approvedAmount: 600, currency: 'EGP' }, wallet: { balance, currency: 'EGP' } } });
    assert.match(html, balance < 600 ? /Insufficient wallet balance/ : /Wallet balance covers/);
    assert.equal([...html.matchAll(/<button[^>]*disabled=""[^>]*>Pay with/g)].length, 2);
  }
});

test('a refreshed paid request hides an older blocked eligibility preview', () => {
  const html = render({ data: { data: { status: 'BLOCKED', approvedAmount: 600, currency: 'EGP' },
    request: { requestStatus: 'submitted', coordinatorDecision: 'approved', settlementStatus: 'paid' } } });
  assert.match(html, /Payment received/); assert.doesNotMatch(html, /Pay with Wallet/);
});
