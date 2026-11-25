import test from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';

async function setup(t) {
  const root = fileURLToPath(new URL('../', import.meta.url));
  const vite = await createServer({
    root,
    configFile: `${root}vite.config.js`,
    logLevel: 'error',
    server: { middlewareMode: true, hmr: false, ws: false, watch: null },
  });
  t.after(async () => {
    await vite.close();
  });
  const { default: WorkflowBadge } = await vite.ssrLoadModule('/src/components/advising/WorkflowBadge.jsx');
  return { WorkflowBadge };
}

test('WorkflowBadge renders standard student advising workflow status and blocking step', async t => {
  const { WorkflowBadge } = await setup(t);
  const student = {
    workflowStatus: 'processed',
    blockingStep: null,
  };
  const html = renderToStaticMarkup(createElement(WorkflowBadge, { student }));
  assert.match(html, /acl-workflow-badge/);
  assert.match(html, /acl-workflow-state--complete/);
  assert.match(html, /Processed/);
  assert.match(html, /No blocker/);
});

test('WorkflowBadge formats extra-hours requests when passed via request or student prop', async t => {
  const { WorkflowBadge } = await setup(t);

  // Approved request with no blocker
  const approvedReq = {
    coordinatorDecision: 'approved',
    requestStatus: 'submitted',
    settlementStatus: 'paid',
  };
  const approvedHtml = renderToStaticMarkup(createElement(WorkflowBadge, { request: approvedReq }));
  assert.match(approvedHtml, /acl-workflow-state--complete/);
  assert.match(approvedHtml, /Approved/);
  assert.match(approvedHtml, /No blocker/);

  // Pending request awaiting coordinator decision
  const pendingReq = {
    coordinatorDecision: 'pending',
    requestStatus: 'submitted',
  };
  const pendingHtml = renderToStaticMarkup(createElement(WorkflowBadge, { request: pendingReq }));
  assert.match(pendingHtml, /acl-workflow-state--awaiting-approval/);
  assert.match(pendingHtml, /Pending/);
  assert.match(pendingHtml, /Coordinator decision/);

  // Cancelled request with coordinator decision subtitle
  const cancelledReq = {
    coordinatorDecision: 'approved',
    requestStatus: 'cancelled',
    settlementStatus: 'refunded',
  };
  const cancelledHtml = renderToStaticMarkup(createElement(WorkflowBadge, { request: cancelledReq }));
  assert.match(cancelledHtml, /acl-workflow-state--reopened/);
  assert.match(cancelledHtml, /Cancelled/);
  assert.match(cancelledHtml, /Coordinator decision: Approved/);

  // Approved with awaiting payment choice
  const paymentChoiceReq = {
    coordinatorDecision: 'approved',
    requestStatus: 'submitted',
    settlementStatus: 'awaiting_payment_choice',
  };
  const choiceHtml = renderToStaticMarkup(createElement(WorkflowBadge, { request: paymentChoiceReq }));
  assert.match(choiceHtml, /Settlement choice/);

  // Approved with payment deferred
  const deferredReq = {
    coordinatorDecision: 'approved',
    requestStatus: 'submitted',
    settlementStatus: 'deferred_to_next_installment',
  };
  const deferredHtml = renderToStaticMarkup(createElement(WorkflowBadge, { request: deferredReq }));
  assert.match(deferredHtml, /Payment deferred/);

  // Passing extra-hours request through student prop also resolves cleanly
  const studentPropHtml = renderToStaticMarkup(createElement(WorkflowBadge, { student: cancelledReq }));
  assert.match(studentPropHtml, /Cancelled/);
  assert.match(studentPropHtml, /Coordinator decision: Approved/);
});
