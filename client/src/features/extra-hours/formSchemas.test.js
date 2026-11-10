/* global process */
import test from 'node:test';
import assert from 'node:assert/strict';
import { extraHoursFormSchema, decisionFormSchema } from './formSchemas.js';
import { money, cairoDate, displayStatus, errorMessage, submissionErrorMessage } from './presentation.js';

test('selected rows validate while disabled unselected inputs may omit their hours', () => {
  const parsed = extraHoursFormSchema.parse({ courses: { a: { selected: true, hours: '2' }, b: { selected: false } } });
  assert.equal(parsed.courses.a.hours, 2);
});
test('empty selection and missing or zero selected hours produce actionable validation', () => {
  for (const courses of [{}, { a: { selected: false } }, { a: { selected: true } }, { a: { selected: true, hours: 0 } }]) {
    assert.equal(extraHoursFormSchema.safeParse({ courses }).success, false);
  }
});
test('response notes require content, trim whitespace and enforce the length limit', () => {
  assert.equal(decisionFormSchema.safeParse({ decision: 'approved', responseNote: ' ' }).success, false);
  assert.equal(decisionFormSchema.safeParse({ decision: 'rejected', responseNote: 'x'.repeat(2001) }).success, false);
  assert.equal(decisionFormSchema.parse({ decision: 'approved', responseNote: ' Checked ' }).responseNote, 'Checked');
});
test('piaster API amounts are displayed as EGP, and statuses have readable labels', () => {
  assert.match(money(260000), /2,600/);
  assert.equal(money(null), '—');
  assert.equal(displayStatus('awaiting_payment_choice'), 'Awaiting payment choice');
  assert.equal(displayStatus(null), 'Not chosen');
});
test('timestamps display in Cairo regardless of the browser/server default timezone', () => {
  const previous = process.env.TZ;
  try {
    process.env.TZ = 'America/Los_Angeles'; const west = cairoDate('2026-11-07T12:00:00Z');
    process.env.TZ = 'Asia/Tokyo'; assert.equal(cairoDate('2026-11-07T12:00:00Z'), west);
  } finally { if (previous === undefined) delete process.env.TZ; else process.env.TZ = previous; }
});

test('deselected stale invalid hours cannot block selected courses; selected invalid hours still fail', () => {
  for (const hours of ['bad', -1, 100, NaN, null]) {
    const parsed = extraHoursFormSchema.parse({ courses: { a: { selected: true, hours: '2' }, b: { selected: false, hours } } });
    assert.deepEqual(parsed.courses.b, { selected: false });
    assert.equal(parsed.courses.a.hours, 2);
  }
  for (const hours of ['bad', -1, 100, NaN, null, 0, undefined]) assert.equal(extraHoursFormSchema.safeParse({ courses: { a: { selected: true, hours } } }).success, false);
});

test('API validation details and actionable server errors are preserved; uncertain submissions advise checking history', () => {
  const validation = { response: { status: 400, data: { error: { message: 'Check the submitted fields.', details: [{ message: 'Requested hours must be positive.' }] } } } };
  assert.match(errorMessage(validation), /Requested hours must be positive/);
  const denied = { response: { status: 403, data: { error: { message: 'Only the assigned Advisor may request extra hours.' } } } };
  assert.equal(submissionErrorMessage(denied), denied.response.data.error.message);
  for (const error of [new Error('Network error'), { response: { status: 500, data: { error: { message: 'An unexpected error occurred.' } } } }]) assert.match(submissionErrorMessage(error), /Check your requests before submitting again/);
  assert.doesNotMatch(submissionErrorMessage({ response: { status: 500, data: { error: { message: 'An unexpected error occurred.' } } } }), /An unexpected error occurred/);
});

test('expected non-editable-draft 409 stays actionable instead of becoming a generic or uncertain submission error', () => {
  const error = { response: { status: 409, data: { error: { code: 'DRAFT_NOT_EDITABLE', message: 'Extra-hours requests require an editable advising draft.' } } } };
  assert.equal(submissionErrorMessage(error), error.response.data.error.message);
  assert.doesNotMatch(submissionErrorMessage(error), /unexpected|could not be confirmed/);
});

test('graduation restriction messages are actionable without exposing internal policy commentary', () => {
  for (const code of ['PLAN_APPLICABILITY_UNCONFIRMED', 'GRADUATION_EXCEPTION_UNCONFIRMED']) {
    const error = { response: { status: 409, data: { error: { code, message: 'Evidence (requirement 113); unresolved policy needs TA confirmation.', details: [{ message: 'Internal policy discussion' }] } } } };
    const message = submissionErrorMessage(error);
    assert.match(message, /Contact the Coordinator/);
    assert.match(message, /more than three extra hours/);
    assert.doesNotMatch(message, /requirement|TA|unresolved|Internal/);
  }
});
