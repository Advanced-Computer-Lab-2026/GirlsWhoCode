import test, { mock } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import axios from 'axios';
import { createServer } from 'vite';

const root = fileURLToPath(new URL('../', import.meta.url));
const blocked = {
  status: 'BLOCKED', readyForConfirmation: false, approvedAmount: 600, currency: null,
  installmentReference: null, installmentDueDate: null,
  blockingReasons: [
    { code: 'APPROVED_ITEMIZATION_CONTRACT_UNCONFIRMED', message: 'Immutable approved itemization is unconfirmed.' },
    { code: 'CURRENCY_AND_PRECISION_CONTRACT_UNCONFIRMED', message: 'Currency and precision are unconfirmed.' },
    { code: 'NEXT_INSTALLMENT_CONTRACT_UNCONFIRMED', message: 'Authoritative next installment is unavailable.' },
    { code: 'ACTIVATION_CONTRACT_UNCONFIRMED', message: 'Transactional activation is unavailable.' },
  ],
};
let vite, Panel, apiCalls = 0;
test.before(async () => {
  mock.method(globalThis, 'fetch', () => { apiCalls++; assert.fail('Deferral panel must not call fetch'); });
  mock.method(axios.Axios.prototype, 'request', () => { apiCalls++; assert.fail('Deferral panel must not call any API'); });
  vite = await createServer({ root, configFile: `${root}vite.config.js`, envDir: false, logLevel: 'error',
    server: { middlewareMode: true, hmr: false, ws: false, watch: null } });
  ({ default: Panel } = await vite.ssrLoadModule('/src/features/extra-hours-payment/DeferredPaymentPanel.jsx'));
});
test.after(async () => {
  await vite?.close();
  mock.restoreAll();
  assert.equal(apiCalls, 0);
});
const html = props => renderToStaticMarkup(h(Panel, props));
function all(node, predicate) {
  if (!node || typeof node !== 'object') return [];
  return [...(predicate(node) ? [node] : []), ...[node.props?.children].flat(Infinity).flatMap(child => all(child, predicate))];
}

test('approved amount appears without invented currency or precision', () => {
  const result = html({ eligibility: { ...blocked, approvedAmount: 600.125 } });
  assert.match(result, /Approved amount<\/dt><dd>600\.125/);
  assert.match(result, /Approved currency<\/dt><dd>Unknown \/ unconfirmed/);
  assert.match(result, /Confirmation rechecks the approved amount/);
  assert.doesNotMatch(result, /EGP|USD/);
});

test('deferred charge remains outstanding and successful confirmation would activate courses immediately', () => {
  const result = html({ eligibility: blocked });
  assert.match(result, /added to your next university installment/);
  assert.match(result, /amount remains outstanding/);
  assert.match(result, /not a payment or a paid receipt/);
  assert.match(result, /Successful confirmation will immediately activate the approved hours and courses/);
  assert.match(result, /preview does not create a charge or activate anything/);
});

test('missing installment reference and due date are unconfirmed, not fabricated', () => {
  const result = html({ eligibility: blocked });
  assert.match(result, /Next installment reference<\/dt><dd>Unconfirmed \/ not provided/);
  assert.match(result, /Installment due date<\/dt><dd>Unconfirmed \/ not provided/);
  assert.doesNotMatch(result, /<time/);
});

test('trusted caller-supplied installment reference and calendar date display without time-zone shifts', () => {
  const result = html({ eligibility: { ...blocked, currency: 'EGP' }, installmentReference: 'TEST-INSTALLMENT', installmentDueDate: '2027-02-01' });
  assert.match(result, /TEST-INSTALLMENT/);
  assert.match(result, /Approved currency<\/dt><dd>EGP/);
  assert.match(result, /<time dateTime="2027-02-01">2027-02-01<\/time>/i);
  assert.match(result, /confirmation is not yet available/);
});

test('invalid dates and unlinked due dates are not presented as installment facts', () => {
  for (const installmentDueDate of ['invalid', '2027-02-30', '2027-13-01', '2027-02-01T00:00:00Z', null]) {
    const result = html({ eligibility: blocked, installmentReference: 'TEST', installmentDueDate });
    assert.match(result, /Installment due date<\/dt><dd>Unconfirmed \/ not provided/);
    assert.doesNotMatch(result, /<time/);
  }
  assert.doesNotMatch(html({ eligibility: blocked, installmentDueDate: '2027-02-01' }), /<time/);
});

test('confirmation is disabled even if a caller claims readiness', () => {
  for (const eligibility of [null, blocked, { ...blocked, status: 'INELIGIBLE' }, { ...blocked, status: 'READY', readyForConfirmation: true }]) {
    const tree = Panel({ eligibility });
    const buttons = all(tree, node => node.type === 'button');
    assert.equal(buttons.length, 1);
    assert.equal(buttons[0].props.disabled, true);
    assert.equal(buttons[0].props.type, 'button');
    assert.equal(buttons[0].props.onClick, undefined);
    assert.equal(all(tree, node => node.type === 'form' || node.type === 'a' || node.type === 'input').length, 0);
    assert.doesNotMatch(html({ eligibility }).replace(/<[^>]*>/g, ''), /wallet|gateway|checkout|card/i);
  }
});

test('blocked state displays every supplied blocking reason', () => {
  const result = html({ eligibility: blocked });
  assert.match(result, /Deferral is unavailable for the reasons below/);
  for (const reason of blocked.blockingReasons) assert.ok(result.includes(reason.message));
});

test('ineligible state is distinct and approved amount may be unavailable', () => {
  const result = html({ eligibility: { ...blocked, status: 'INELIGIBLE', approvedAmount: null,
    blockingReasons: [{ code: 'CONFIRMED_PAY_LATER_REQUIRED', message: 'A confirmed Pay Later choice is required.' }] } });
  assert.match(result, /not eligible for deferral/);
  assert.match(result, /A confirmed Pay Later choice is required/);
  assert.match(result, /Approved amount<\/dt><dd>Unavailable/);
  assert.doesNotMatch(result, /Deferral is unavailable for the reasons below/);
});

test('missing eligibility and malformed amounts do not imply a successful deferral', () => {
  assert.match(html({}), /Deferral eligibility is unconfirmed/);
  for (const approvedAmount of [null, undefined, 0, -1, NaN, Infinity, '600']) {
    assert.match(html({ eligibility: { ...blocked, approvedAmount } }), /Approved amount<\/dt><dd>Unavailable/);
  }
});

test('displayed references and messages are escaped, with no financial API calls', () => {
  const result = html({ eligibility: { ...blocked, blockingReasons: [{ code: 'TEST', message: '<script>test</script>' }] },
    installmentReference: '<img src=x>' });
  assert.match(result, /&lt;script&gt;/);
  assert.match(result, /&lt;img/);
  assert.doesNotMatch(result, /<script>|<img/);
  assert.equal(apiCalls, 0);
});
