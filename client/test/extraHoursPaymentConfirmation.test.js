import test, { mock } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import axios from 'axios';
import { createServer } from 'vite';

const root = fileURLToPath(new URL('../', import.meta.url));
// Synthetic policy-result fixtures only; no financial records are persisted.
const paid = { status: 'AVAILABLE', documentType: 'PAID_RECEIPT', downloadAvailable: false, blockingReasons: [],
  document: { amount: 600, currency: 'EGP', paymentMethod: 'WALLET', transactionReference: 'SYNTHETIC-PAYMENT', settlementDate: '2026-11-07T10:00:00.000Z' } };
const deferred = { status: 'AVAILABLE', documentType: 'DEFERRED_CONFIRMATION', downloadAvailable: false, blockingReasons: [],
  document: { amountDue: 600, currency: 'EGP', installmentReference: 'SYNTHETIC-INSTALLMENT', confirmationDate: '2026-11-07T10:00:00.000Z' } };
let vite, Panel, apiCalls = 0;
test.before(async () => {
  mock.method(globalThis, 'fetch', () => { apiCalls++; assert.fail('Panel cannot call fetch'); });
  mock.method(axios.Axios.prototype, 'request', () => { apiCalls++; assert.fail('Panel cannot call an API'); });
  vite = await createServer({ root, configFile: `${root}vite.config.js`, envDir: false, logLevel: 'error',
    server: { middlewareMode: true, hmr: false, ws: false, watch: null } });
  ({ default: Panel } = await vite.ssrLoadModule('/src/features/extra-hours-payment/PaymentConfirmationPanel.jsx'));
});
test.after(async () => { await vite?.close(); mock.restoreAll(); assert.equal(apiCalls, 0); });
const html = props => renderToStaticMarkup(h(Panel, props));
function all(node, predicate) {
  if (!node || typeof node !== 'object') return [];
  return [...(predicate(node) ? [node] : []), ...[node.props?.children].flat(Infinity).flatMap(child => all(child, predicate))];
}

for (const method of ['WALLET', 'PAYMENT_GATEWAY']) {
  test(`synthetic paid receipt displays authoritative ${method} details`, () => {
    const result = html({ confirmation: { ...paid, document: { ...paid.document, paymentMethod: method } } });
    assert.match(result, />Paid receipt</); assert.match(result, /Amount paid/); assert.match(result, /600 EGP/);
    assert.match(result, method === 'WALLET' ? /Wallet/ : /Payment Gateway/);
    assert.match(result, /SYNTHETIC-PAYMENT/); assert.match(result, /Payment date/);
    assert.match(result, /dateTime="2026-11-07T10:00:00.000Z"/i);
    assert.doesNotMatch(result, /Related installment|amount remains outstanding/);
  });
}

test('synthetic deferred confirmation shows outstanding amount and never becomes a paid receipt', () => {
  const result = html({ confirmation: deferred });
  assert.match(result, />Deferred-payment confirmation</); assert.match(result, /Amount due/);
  assert.match(result, /600 EGP/); assert.match(result, /SYNTHETIC-INSTALLMENT/);
  assert.match(result, /Confirmation date/); assert.match(result, /remains outstanding/);
  assert.match(result, /not a paid receipt/);
  assert.doesNotMatch(result, />Paid receipt<|Amount paid|Payment method|Transaction reference/);
});

test('download is disabled without an authenticated page download handler', () => {
  for (const confirmation of [null, paid, deferred, { ...paid, downloadAvailable: true }, { status: 'BLOCKED' }, { status: 'UNAVAILABLE' }]) {
    const tree = Panel({ confirmation }), buttons = all(tree, node => node.type === 'button');
    assert.equal(buttons.length, 1); assert.equal(buttons[0].props.disabled, true);
    assert.equal(buttons[0].props.type, 'button'); assert.equal(buttons[0].props.onClick, undefined);
    assert.equal(all(tree, node => ['input', 'form', 'a'].includes(node.type)).length, 0);
  }
});

test('only complete available evidence enables the page download handler; pending and errors are announced', () => {
  const onDownload = () => {};
  const confirmation = { ...deferred, downloadAvailable: true };
  let button = all(Panel({ confirmation, onDownload }), node => node.type === 'button')[0];
  assert.equal(button.props.disabled, false); assert.equal(button.props.onClick, onDownload);
  button = all(Panel({ confirmation, onDownload, downloading: true }), node => node.type === 'button')[0];
  assert.equal(button.props.disabled, true); assert.match(button.props.children, /Downloading/);
  assert.match(html({ confirmation, onDownload, downloadError: 'Refresh and retry.' }), /role="alert"/);
  for (const status of ['BLOCKED', 'UNAVAILABLE']) {
    assert.equal(all(Panel({ confirmation: { ...confirmation, status }, onDownload }), node => node.type === 'button')[0].props.disabled, true);
  }
});

test('loading and error states suppress stale success details', () => {
  const loading = html({ confirmation: paid, loading: true });
  assert.match(loading, /Loading confirmation availability/); assert.doesNotMatch(loading, /SYNTHETIC|Amount paid/);
  const error = html({ confirmation: paid, error: 'private backend details' });
  assert.match(error, /Unable to load confirmation availability/);
  assert.doesNotMatch(error, /SYNTHETIC|Amount paid|private backend details/);
});

test('unavailable and blocked evidence cannot render financial success', () => {
  for (const status of ['UNAVAILABLE', 'BLOCKED', 'PAYMENT_PENDING', 'FAILED', 'CANCELLED']) {
    const result = html({ confirmation: { ...paid, status,
      blockingReasons: [{ code: 'PRODUCER_CONTRACT_UNVERIFIED', message: 'Producer contract cannot be verified.' }] } });
    assert.doesNotMatch(result, /SYNTHETIC|Amount paid|>Paid receipt</);
    if (status === 'UNAVAILABLE') assert.match(result, /No completed settlement confirmation/);
    if (status === 'BLOCKED') assert.match(result, /blocked by incomplete/);
  }
});

test('incomplete AVAILABLE data fails closed without inventing amounts, currency or references', () => {
  for (const document of [null, {}, { ...paid.document, currency: null }, { ...paid.document, amount: 0 },
    { ...paid.document, amount: NaN }, { ...paid.document, transactionReference: '' },
    { ...paid.document, paymentMethod: 'NEXT_UNIVERSITY_INSTALLMENT' }, { ...paid.document, settlementDate: 'invalid' },
    { ...paid.document, settlementDate: '2026-02-30T10:00:00.000Z' }]) {
    const result = html({ confirmation: { ...paid, document } });
    assert.match(result, /blocked by incomplete/); assert.doesNotMatch(result, /Amount paid|SYNTHETIC-PAYMENT/);
  }
  for (const document of [{ ...deferred.document, installmentReference: null }, { ...deferred.document, confirmationDate: null }]) {
    const result = html({ confirmation: { ...deferred, document } });
    assert.match(result, /blocked by incomplete/); assert.doesNotMatch(result, /Amount due|SYNTHETIC-INSTALLMENT/);
  }
});

test('missing result is unconfirmed; fields are escaped and no API calls occur', () => {
  assert.match(html({}), /availability is unconfirmed/);
  const result = html({ confirmation: { ...paid, document: { ...paid.document, transactionReference: '<script>test</script>' } } });
  assert.match(result, /&lt;script&gt;/); assert.doesNotMatch(result, /<script>/);
  assert.equal(apiCalls, 0);
});
