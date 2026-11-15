import test from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';
import { eligibilityEvidence } from '../src/features/extra-hours/eligibilityPresentation.js';

test('snapshot renders absent, partial and complete recorded evidence without inventing historical values', async t => {
  const root = fileURLToPath(new URL('../', import.meta.url));
  const vite = await createServer({ root, configFile: `${root}vite.config.js`, server: { middlewareMode: true, hmr: false, ws: false, watch: null }, logLevel: 'error' });
  t.after(() => vite.close());
  const { EligibilitySnapshot } = await vite.ssrLoadModule('/src/features/extra-hours/EligibilitySnapshot.jsx');
  const render = (eligibility, pending = false) => renderToStaticMarkup(createElement(EligibilitySnapshot, { eligibility, pending }));
  for (const legacy of [undefined, null, { eligible: true }, { eligible: true, checks: {} }, { eligible: true, checks: { gpa: 0 } }]) {
    const html = render(legacy);
    assert.match(html, legacy?.checks?.gpa === 0 ? /Only partial eligibility evidence was recorded/ : /Detailed eligibility information was not recorded/);
    assert.doesNotMatch(html, /Unavailable|34 hours|Not recorded|will run current eligibility/);
    assert.match(html, /not a current eligibility assessment/);
    if (legacy?.eligible) assert.match(html, /Recorded eligibility result: Eligible/);
    if (legacy?.checks?.gpa === 0) assert.match(html, /Recorded GPA<\/dt><dd[^>]*>0<\/dd>/);
  }
  const partial = render({ eligible: false, checks: { reservedHours: 0, probation: false, absoluteMaximum: 32, policyNote: 'Recorded restriction. Requirement 113 needs TA clarification.' } }, true);
  assert.match(partial, /Other reserved hours<\/dt><dd[^>]*>0 hours/);
  assert.match(partial, /Not on probation/);
  assert.match(partial, /32 hours/);
  assert.doesNotMatch(partial, /Recorded restriction|Requirement 113|TA clarification/);
  assert.match(partial, /Recorded eligibility result: Not eligible/);
  assert.match(partial, /Eligibility and costs are checked again/);
  assert.doesNotMatch(partial, /Standard allowance|34 hours|Projected course load/);
  const checks = { standardHours: 24, projectedHours: 27, reservedHours: 0, probation: false, absoluteMaximum: 34, acceptedPlanId: null, graduationEvidence: 'no_accepted_plan', graduationStatus: 'unconfirmed', allowedHours: 24, requestedHours: 3, policyNote: 'Recorded policy restriction.' };
  const complete = render({ eligible: true, checks });
  assert.doesNotMatch(complete, /Only partial|Detailed eligibility information was not recorded|Unavailable/);
  assert.match(complete, /24 hours/); assert.match(complete, /27 hours/);
  assert.match(complete, /No accepted plan recorded at this check/);
  const accepted = render({ eligible: true, checks: { ...checks, acceptedPlanId: 'plan-123', graduationEvidence: 'accepted_plan_applicability_unconfirmed' } });
  assert.doesNotMatch(accepted, /plan-123/);
  assert.match(accepted, /Accepted graduation plan on file; current applicability unconfirmed/);
  assert.equal((accepted.match(/Accepted graduation plan on file; current applicability unconfirmed/g) ?? []).length, 1);
  assert.doesNotMatch(accepted, /Graduation-plan evidence/);
  const hidden = render({ eligible: true, checks: { fixture: true, testFixture: true, debug: { fixture: true }, seedId: 'internal-secret', gpa: 2, standardAllowance: 28, selectedBaseHours: 20, requestedTotalHours: 22, graduatingWithinOneYear: false } });
  assert.match(hidden, /Only partial eligibility evidence/);
  assert.doesNotMatch(hidden, /Fixture|fixture|internal-secret|Seed|Debug/);
  for (const label of ['Recorded GPA', 'Recorded standard allowance', 'Recorded selected base hours', 'Recorded requested total hours', 'Recorded graduating-within-one-year assessment']) assert.ok(hidden.includes(label));
  const fixtureOnly = render({ eligible: true, checks: { fixture: true } });
  assert.match(fixtureOnly, /Detailed eligibility information was not recorded/);
  assert.doesNotMatch(fixtureOnly, /<dl|Fixture/);
  const bachelor = render({ eligible: true, checks: { source: 'BACHELOR_PROJECT', bachelorProjectEligible: true, additionalCourseCount: 0, selectedOfferingIds: ['offering-1'] } });
  assert.match(bachelor, /Bachelor Project/); assert.match(bachelor, /Bachelor Project Eligible/); assert.doesNotMatch(bachelor, /offering-1/); assert.match(bachelor, /Recorded course offerings/);
});

test('snapshot formatting retains partial evidence and does not mutate or fill missing checks', () => {
  for (const checks of [undefined, null, [], 'invalid']) assert.deepEqual(eligibilityEvidence(checks).fields, []);
  const checks = { standardHours: 24, reservedHours: 0, probation: false, gpa: 0, acceptedPlanId: null };
  const before = structuredClone(checks);
  const result = eligibilityEvidence(checks);
  assert.equal(result.complete, false);
  assert.deepEqual(checks, before);
  assert.equal(result.fields.some(([label]) => label === 'Absolute maximum'), false);
  assert.equal(result.fields.some(([label]) => label === 'Graduation-plan evidence'), false);
});

test('approved cancelled/refunded history is clearly read-only and active requests are not called historical', async t => {
  const root = fileURLToPath(new URL('../', import.meta.url));
  const vite = await createServer({ root, configFile: `${root}vite.config.js`, server: { middlewareMode: true, hmr: false, ws: false, watch: null }, logLevel: 'error' });
  t.after(() => vite.close());
  const { RequestHistoryNotice } = await vite.ssrLoadModule('/src/features/extra-hours/ExtraHoursUI.jsx');
  const render = request => renderToStaticMarkup(createElement(RequestHistoryNotice, { request }));
  const approved = { coordinatorDecision: 'approved', requestStatus: 'submitted', settlementStatus: 'awaiting_payment_choice' };
  assert.equal(render(approved), '');
  for (const status of ['cancelled', 'withdrawn']) {
    const html = render({ ...approved, requestStatus: status, settlementStatus: 'refunded' });
    assert.match(html, /Historical approved request/);
    assert.match(html, /Settlement: Refunded/);
    assert.match(html, /does not grant usable extra hours/);
    assert.doesNotMatch(html, /<button|<a /);
  }
  assert.match(render({ ...approved, settlementStatus: 'refunded' }), /Historical approved request/);
  assert.equal(render({ ...approved, coordinatorDecision: 'rejected', requestStatus: 'cancelled' }), '');
});

test('graduation evidence is consolidated without altering data or exposing internal enum values', () => {
  const checks = { acceptedPlanId: '0123456789abcdef01234567', graduationEvidence: 'accepted_plan_applicability_unconfirmed', graduationStatus: 'unconfirmed', fixture: true };
  const before = structuredClone(checks);
  const { fields } = eligibilityEvidence(checks);
  assert.equal(fields.filter(([label]) => label.startsWith('Graduation plan')).length, 1);
  assert.ok(fields.some(([, value]) => value === 'Accepted graduation plan on file; current applicability unconfirmed.'));
  assert.deepEqual(checks, before);
  assert.doesNotMatch(JSON.stringify(fields), /0123456789abcdef01234567|fixture|accepted_plan_applicability_unconfirmed/);
  const distinct = eligibilityEvidence({ ...checks, graduationEvidence: 'no_accepted_plan', graduatingWithinOneYear: false });
  assert.ok(distinct.fields.some(([label]) => label === 'Graduation-plan evidence'));
  assert.ok(distinct.fields.some(([label, value]) => label === 'Recorded graduating-within-one-year assessment' && value === 'No'));
  const unknown = eligibilityEvidence({ graduationEvidence: 'internal_evidence_ref_123', graduationStatus: 'internal_status' });
  assert.doesNotMatch(JSON.stringify(unknown.fields), /internal_evidence_ref|internal_status/);
});

test('decision confirmations and finalized responses have accessible outcome-specific presentation', async t => {
  const root = fileURLToPath(new URL('../', import.meta.url));
  const vite = await createServer({ root, configFile: `${root}vite.config.js`, server: { middlewareMode: true, hmr: false, ws: false, watch: null }, logLevel: 'error' });
  t.after(() => vite.close());
  const { CoordinatorResponse, DecisionConfirmation } = await vite.ssrLoadModule('/src/features/extra-hours/DecisionFeedback.jsx');
  for (const decision of ['approved', 'rejected']) {
    const confirmation = renderToStaticMarkup(createElement(DecisionConfirmation, { decision }));
    assert.match(confirmation, new RegExp(`Request ${decision} successfully\\.`));
    assert.match(confirmation, /role="status"/);
    assert.doesNotMatch(confirmation, /role="alert"/);
    const html = renderToStaticMarkup(createElement(CoordinatorResponse, { request: { coordinatorDecision: decision, responseNote: 'A long note\n' + 'Academic reasoning '.repeat(120), respondedAt: '2026-11-07T12:00:00Z' } }));
    assert.match(html, new RegExp(`Request ${decision}`));
    assert.match(html, new RegExp(`eh-response--${decision}`));
    assert.match(html, /Finalized decision · Read only/);
    assert.match(html, /<time dateTime="2026-11-07T12:00:00Z"/);
    assert.match(html, /Academic reasoning/);
    assert.doesNotMatch(html, /<textarea|<button/);
  }
});

test('full snapshot remains expanded with recorded checks and warnings available before any decision', async t => {
  const root = fileURLToPath(new URL('../', import.meta.url));
  const vite = await createServer({ root, configFile: `${root}vite.config.js`, server: { middlewareMode: true, hmr: false, ws: false, watch: null }, logLevel: 'error' });
  t.after(() => vite.close());
  const { EligibilitySnapshot } = await vite.ssrLoadModule('/src/features/extra-hours/EligibilitySnapshot.jsx');
  for (const eligibility of [undefined, { eligible: false, checks: { probation: true, standardHours: 24, requestedHours: 3, projectedHours: 27, graduationStatus: 'unconfirmed' } }, { eligible: true, checks: { probation: false, absoluteMaximum: 34 } }]) {
    const before = structuredClone(eligibility);
    const html = renderToStaticMarkup(createElement(EligibilitySnapshot, { eligibility, pending: true }));
    assert.doesNotMatch(html, /<details|<summary|hidden=|aria-hidden|display:\s*none/);
    assert.match(html, /Eligibility snapshot/);
    assert.match(html, /not a current eligibility assessment/);
    assert.match(html, /Eligibility and costs are checked again when you approve/);
    assert.match(html, eligibility?.checks ? /Only partial eligibility evidence/ : /Detailed eligibility information was not recorded/);
    if (eligibility?.eligible === false) {
      for (const text of ['Not eligible', 'On probation', '24 hours', '3 hours', '27 hours', 'Unconfirmed']) assert.ok(html.includes(text));
    }
    assert.deepEqual(eligibility, before);
  }
});
