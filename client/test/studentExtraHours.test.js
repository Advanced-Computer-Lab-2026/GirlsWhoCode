import test from 'node:test';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { createServer } from 'vite';
import { fileURLToPath } from 'node:url';
import { navigationByRole } from '../src/components/layout/navigation.js';

test('Extra Hours navigation is visible only for Advising Students', () => {
  assert.equal(navigationByRole.ADVISING_STUDENT.find(item => item.label === 'Extra Hours').to, '/student/extra-hours');
  for (const role of ['NORMAL_STUDENT', 'ADVISOR', 'COORDINATOR', 'ADMINISTRATOR']) assert.equal(navigationByRole[role].some(item => item.to === '/student/extra-hours'), false);
});

test('merged role navigation has no duplicate destinations', () => {
  for (const [role, items] of Object.entries(navigationByRole)) {
    const destinations = items.map(item => item.to);
    assert.equal(new Set(destinations).size, destinations.length, role);
  }
});
test('actual list renders server statuses, only authorized workflow links and honest empty state', async t => {
  const root = fileURLToPath(new URL('../', import.meta.url));
  const vite = await createServer({ root, configFile: `${root}vite.config.js`, envDir: false, logLevel: 'error', server: { middlewareMode: true, hmr: false, ws: false, watch: null } });
  t.after(() => vite.close());
  const { ExtraHoursRequestList } = await vite.ssrLoadModule('/src/pages/StudentExtraHoursPage.jsx');
  const html = items => renderToStaticMarkup(createElement(MemoryRouter, null, createElement(ExtraHoursRequestList, { items })));
  const base = { requestId: '1'.repeat(24), requestedHours: 1, coordinatorDecision: 'APPROVED', requestStatus: 'SUBMITTED', settlementStatus: 'AWAITING_PAYMENT_CHOICE', approvedAmount: 600.25, courses: [], explanation: 'Choose payment timing.' };
  assert.match(html([{ ...base, choiceAvailable: true }]), /Choose Pay Now \/ Pay Later/);
  assert.match(html([{ ...base, deferralReviewAvailable: true, paymentChoice: 'PAY_LATER' }]), /deferred-payment/);
  const pending = html([{ ...base, choiceAvailable: false, coordinatorDecision: 'PENDING', explanation: 'Awaiting Coordinator approval.' }]);
  assert.match(pending, /Pending/); assert.match(pending, /Awaiting the Coordinator/); assert.doesNotMatch(pending, /payment-choice|deferred-payment/);
  assert.match(html([]), /No extra-hours requests were found for your account/);
  assert.match(html([{ ...base, approvedAmount: 600.254 }]), /600\.254/);
  for (const settlementStatus of ['PAID', 'DEFERRED_TO_NEXT_INSTALLMENT']) {
    assert.match(html([{ ...base, settlementStatus }]), /View or download confirmation/);
    assert.doesNotMatch(html([{ ...base, settlementStatus, paymentReviewRequired: true }]), /View or download confirmation/);
    assert.doesNotMatch(html([{ ...base, settlementStatus, requestStatus: 'CANCELLED' }]), /View or download confirmation/);
  }
});
