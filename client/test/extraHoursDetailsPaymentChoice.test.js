import test from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { createServer } from 'vite';

const root = fileURLToPath(new URL('../', import.meta.url));
const requestId = '1'.repeat(24);
const detailsPath = `/student/extra-hours/${requestId}`;
const paymentPath = `${detailsPath}/payment-choice`;
let vite, Details;

test.before(async () => {
  vite = await createServer({ root, configFile: `${root}vite.config.js`, logLevel: 'error',
    server: { middlewareMode: true, hmr: false, ws: false, watch: null },
    plugins: [{ name: 'details-payment-choice-test-runtime', enforce: 'pre',
      transform(code, id) {
        // Mock only the resource boundary. The actual details component,
        // children, Button and React Router all render normally. No HTTP runs.
        if (id.endsWith('/extra-hours/useExtraHoursResource.js')) return `
          export function useExtraHoursResource() {
            return { data: { data: globalThis.__detailsPaymentTest.request },
              loading: false, error: '', retry() {} };
          }`;
      },
    }],
  });
  ({ ExtraHoursDetails: Details } = await vite.ssrLoadModule('/src/features/extra-hours/ExtraHoursDetails.jsx'));
});

test.after(async () => { await vite?.close(); delete globalThis.__detailsPaymentTest; });

function renderDetails(overrides = {}, role = 'student') {
  globalThis.__detailsPaymentTest = { request: {
    id: requestId, studentName: 'Mock advising student', studentNumber: 'TEST-90',
    requestingAdvisor: { name: 'Mock advisor' }, termLabel: '2026/2027 WINTER',
    submittedAt: '2026-11-07T10:00:00Z', requestedHours: 1,
    requestedCourses: [], totalAmountPiasters: 80000, approvedAmountPiasters: 80000,
    requestStatus: 'submitted', coordinatorDecision: 'approved',
    settlementStatus: 'awaiting_payment_choice', settlementOption: null,
    ...overrides,
  } };
  const router = createMemoryRouter([
    { path: '/student/extra-hours/:requestId', element: h(Details, { role }) },
    { path: '/student/extra-hours/:requestId/payment-choice', element: h('h1', null, 'Payment choice destination') },
    { path: '/student/extra-hours/:requestId/confirmation', element: h('h1', null, 'Confirmation destination') },
  ], { initialEntries: [detailsPath] });
  const html = renderToStaticMarkup(h(RouterProvider, { router }));
  const link = [...html.matchAll(/<a\b[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/g)]
    .find(match => match[2].trim() === 'Choose payment option');
  return { html, link, router };
}

test('active approved Advising Student request displays the payment-choice link', () => {
  const app = renderDetails();
  try {
    assert.match(app.html, /Choose payment option/);
    assert.ok(app.link);
    assert.equal(app.link[1], paymentPath);
    assert.doesNotMatch(app.html, /<button\b[^>]*>(?:(?!<\/button>)[\s\S])*Choose payment option/);
  } finally { app.router.dispose(); }
});

const hiddenCases = [
  ['cancelled request', { requestStatus: 'cancelled' }],
  ['withdrawn request', { requestStatus: 'withdrawn' }],
  ['cancelled settlement', { settlementStatus: 'cancelled' }],
  ['refunded settlement', { settlementStatus: 'refunded' }],
  ['pending decision', { coordinatorDecision: 'pending' }],
  ['rejected decision', { coordinatorDecision: 'rejected' }],
  ['pending payment', { settlementStatus: 'payment_pending' }],
  ['paid request', { settlementStatus: 'paid' }],
  ['deferred request', { settlementStatus: 'deferred_to_next_installment' }],
];
for (const [name, overrides] of hiddenCases) {
  test(`payment-choice link is hidden for ${name}`, () => {
    const app = renderDetails(overrides);
    try {
      assert.doesNotMatch(app.html, /Choose payment option/);
      assert.equal(app.link, undefined);
    } finally { app.router.dispose(); }
  });
}

for (const role of ['advisor', 'coordinator', 'administrator']) {
  test(`payment-choice link is hidden for ${role}`, () => {
    const app = renderDetails({}, role);
    try {
      assert.doesNotMatch(app.html, /Choose payment option/);
      assert.equal(app.link, undefined);
    } finally { app.router.dispose(); }
  });
}

test('rendered payment-choice link targets a matching in-memory navigation route', async () => {
  const app = renderDetails();
  try {
    // SSR does not mount Router click effects. Resolve the actual rendered
    // anchor's href through the real router rather than simulating a DOM click.
    await app.router.navigate(app.link[1]);
    assert.equal(app.router.state.location.pathname, paymentPath);
    assert.match(renderToStaticMarkup(h(RouterProvider, { router: app.router })), /Payment choice destination/);
  } finally { app.router.dispose(); }
});

for (const settlementStatus of ['paid', 'deferred_to_next_installment']) test(`94 student details links ${settlementStatus} to the existing confirmation route, with holds hidden`, async () => {
  const app = renderDetails({ settlementStatus });
  try {
    const path = `${detailsPath}/confirmation`;
    assert.match(app.html, new RegExp(`href="${path}"`));
    await app.router.navigate(path);
    assert.match(renderToStaticMarkup(h(RouterProvider, { router: app.router })), /Confirmation destination/);
  } finally { app.router.dispose(); }
  const held = renderDetails({ settlementStatus, paymentReviewRequired: true });
  try { assert.doesNotMatch(held.html, /View or download confirmation/); } finally { held.router.dispose(); }
});
