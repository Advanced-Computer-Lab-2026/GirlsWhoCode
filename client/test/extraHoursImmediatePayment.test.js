import test, { mock } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import axios from 'axios';
import { createServer } from 'vite';

const root = fileURLToPath(new URL('../', import.meta.url));
const blocked = {
  status: 'BLOCKED', readyForSettlement: false, approvedAmount: 600, currency: null,
  blockingReasons: [
    { code: 'APPROVAL_SNAPSHOT_CONTRACT_UNCONFIRMED', message: 'Immutable approval snapshot contract is not confirmed.' },
    { code: 'APPROVED_CURRENCY_CONTRACT_UNCONFIRMED', message: 'Approved currency contract is not confirmed.' },
    { code: 'ACTIVATION_CONTRACT_UNCONFIRMED', message: 'Transactional activation contract is not available.' },
  ],
};
let vite, Panel, apiCalls = 0;
test.before(async () => {
  mock.method(globalThis, 'fetch', () => { apiCalls++; assert.fail('Panel must not call fetch'); });
  mock.method(axios.Axios.prototype, 'request', () => { apiCalls++; assert.fail('Panel must not call any Axios API'); });
  vite = await createServer({ root, configFile: `${root}vite.config.js`, envDir: false, logLevel: 'error',
    server: { middlewareMode: true, hmr: false, ws: false, watch: null } });
  ({ default: Panel } = await vite.ssrLoadModule('/src/features/extra-hours-payment/ImmediatePaymentPanel.jsx'));
});
test.after(async () => {
  await vite?.close();
  mock.restoreAll();
  assert.equal(apiCalls, 0, 'No payment or other API calls');
});

const html = props => renderToStaticMarkup(h(Panel, props));
function all(node, predicate) {
  if (!node || typeof node !== 'object') return [];
  return [...(predicate(node) ? [node] : []), ...[node.props?.children].flat(Infinity).flatMap(child => all(child, predicate))];
}

test('approved amount displays without inventing a currency or locked quote', () => {
  const result = html({ eligibility: blocked });
  assert.match(result, /Approved amount<\/dt><dd>600/);
  assert.match(result, /Approved currency<\/dt><dd>Unknown \/ unconfirmed/);
  assert.match(result, /not a locked payment quote/);
  assert.doesNotMatch(result, /EGP|USD/);
});

test('wallet balance displays only the currency explicitly provided', () => {
  assert.match(html({ eligibility: blocked, walletBalance: 800, walletCurrency: 'EGP' }), /800 \(EGP\)/);
  assert.match(html({ eligibility: blocked, walletBalance: 800 }), /800 \(currency unknown \/ unconfirmed\)/);
  assert.match(html({ eligibility: blocked }), /Wallet balance<\/dt><dd>Not provided/);
});

test('insufficient balance is explained when the two explicit currencies match', () => {
  const result = html({ eligibility: { ...blocked, currency: 'EGP' }, walletBalance: 599, walletCurrency: 'EGP' });
  assert.match(result, /Insufficient wallet balance/);
  assert.match(result, /Payment is not yet available/);
});

test('unknown or different currencies never produce a misleading sufficiency claim', () => {
  for (const props of [{ eligibility: blocked, walletBalance: 10, walletCurrency: 'EGP' },
    { eligibility: { ...blocked, currency: 'EGP' }, walletBalance: 10, walletCurrency: 'USD' }]) {
    const result = html(props);
    assert.match(result, /Wallet sufficiency cannot be confirmed/);
    assert.doesNotMatch(result, /Insufficient wallet balance/);
  }
});

test('an exact wallet balance is not insufficient and still cannot pay', () => {
  const result = html({ eligibility: { ...blocked, currency: 'EGP' }, walletBalance: 600, walletCurrency: 'EGP' });
  assert.doesNotMatch(result, /Insufficient wallet balance/);
  assert.match(result, /Payment is not yet available/);
});

test('Wallet and Payment Gateway options and both actions are disabled for every state', () => {
  for (const eligibility of [null, blocked, { ...blocked, status: 'INELIGIBLE' }, { ...blocked, readyForSettlement: true, status: 'READY' }]) {
    const tree = Panel({ eligibility, walletBalance: 10000 });
    const buttons = all(tree, node => node.type === 'button');
    assert.equal(buttons.length, 2);
    assert.deepEqual(buttons.map(button => button.props.children), ['Pay with Wallet', 'Pay with Payment Gateway']);
    for (const button of buttons) {
      assert.equal(button.props.disabled, true);
      assert.equal(button.props.type, 'button');
      assert.equal(button.props.onClick, undefined);
    }
    assert.equal(all(tree, node => node.type === 'fieldset')[0].props.disabled, true);
    assert.deepEqual(all(tree, node => node.type === 'input').map(input => input.props.value), ['WALLET', 'PAYMENT_GATEWAY']);
    assert.equal(all(tree, node => node.type === 'form' || node.type === 'a').length, 0);
    html({ eligibility });
  }
});

test('blocked state names missing integration contracts', () => {
  const result = html({ eligibility: blocked });
  assert.match(result, /blocked by missing integration contracts/);
  for (const reason of blocked.blockingReasons) assert.ok(result.includes(reason.message));
});

test('method preview selects wallet or sandbox gateway without any execution handler', () => {
  const choices = [];
  const tree = Panel({ eligibility: blocked, selectedMethod: 'WALLET', onMethodChange: method => choices.push(method) });
  assert.equal(all(tree, node => node.type === 'fieldset')[0].props.disabled, false);
  const inputs = all(tree, node => node.type === 'input');
  assert.equal(inputs[0].props.checked, true);
  for (const input of inputs) input.props.onChange();
  assert.deepEqual(choices, ['WALLET', 'PAYMENT_GATEWAY']);
  for (const button of all(tree, node => node.type === 'button')) {
    assert.equal(button.props.disabled, true); assert.equal(button.props.onClick, undefined);
  }
});

test('ineligible state is distinct from blocked state', () => {
  const result = html({ eligibility: { ...blocked, status: 'INELIGIBLE', approvedAmount: null,
    blockingReasons: [{ code: 'CONFIRMED_PAY_NOW_REQUIRED', message: 'A confirmed Pay Now choice is required.' }] } });
  assert.match(result, /not eligible for immediate payment/);
  assert.match(result, /A confirmed Pay Now choice is required/);
  assert.match(result, /Approved amount<\/dt><dd>Unavailable/);
  assert.doesNotMatch(result, /blocked by missing integration contracts/);
});

test('missing and invalid numeric props do not display invented amounts', () => {
  for (const value of [null, undefined, NaN, Infinity, -1, '600']) {
    const result = html({ eligibility: { ...blocked, approvedAmount: value }, walletBalance: value });
    assert.match(result, /Approved amount<\/dt><dd>Unavailable/);
    assert.match(result, /Wallet balance<\/dt><dd>Not provided/);
  }
  assert.match(html({ walletBalance: 0 }), /Wallet balance<\/dt><dd>0/);
});

test('fractional display preserves precision and never collects card data', () => {
  const result = html({ eligibility: { ...blocked, approvedAmount: 600.125 } });
  assert.match(result, /600\.125/);
  assert.match(result, /Do not enter card details here/);
  assert.match(result, /cannot charge money or activate courses/);
  const inputs = all(Panel({ eligibility: blocked }), node => node.type === 'input');
  assert.ok(inputs.every(input => input.props.type === 'radio'));
  assert.equal(apiCalls, 0);
});

test('contract explanation text is escaped rather than executed', () => {
  const result = html({ eligibility: { ...blocked, blockingReasons: [{ code: 'TEST', message: '<script>alert(1)</script>' }] } });
  assert.match(result, /&lt;script&gt;/);
  assert.doesNotMatch(result, /<script>/);
});
