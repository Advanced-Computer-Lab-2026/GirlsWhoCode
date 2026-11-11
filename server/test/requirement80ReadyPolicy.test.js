import test from 'node:test';
import assert from 'node:assert/strict';
import { assertDraftCanBeMarkedReady } from '../src/services/advisingReadyForReviewPolicy.js';

test('Req 80: valid nonempty advising draft passes readiness gate', () => {
  assert.doesNotThrow(() => assertDraftCanBeMarkedReady({ valid: true, courseAssignmentCount: 1, issueCount: 0, issues: [] }));
});

test('Req 80: empty draft cannot become ready even when its validation has no issues', () => {
  assert.throws(() => assertDraftCanBeMarkedReady({ valid: true, courseAssignmentCount: 0, issues: [] }), error =>
    error.status === 409 && error.code === 'EMPTY_SCHEDULE');
});

test('Req 80: validation issues block ready transition and are returned intact', () => {
  const issues = [{ code: 'MISSING_REQUIRED_SLOTS', message: 'Missing tutorial' }];
  assert.throws(() => assertDraftCanBeMarkedReady({ valid: false, courseAssignmentCount: 1, issueCount: 1, issues }), error =>
    error.status === 409 && error.code === 'DRAFT_VALIDATION_FAILED' &&
    error.details.issueCount === 1 && error.details.issues === issues);
});

test('Req 80: invalid draft with missing mandatory course cannot become ready', () => {
  const issues = [{ code: 'MISSING_MANDATORY_COURSE', message: 'Mandatory course missing' }];
  assert.throws(() => assertDraftCanBeMarkedReady({ valid: false, courseAssignmentCount: 2, issueCount: 1, issues }), error =>
    error.code === 'DRAFT_VALIDATION_FAILED' && error.details.issues[0].code === 'MISSING_MANDATORY_COURSE');
});
