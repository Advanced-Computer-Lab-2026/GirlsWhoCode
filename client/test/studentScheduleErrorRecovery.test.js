import test from 'node:test';
import assert from 'node:assert/strict';
import {
  classifyStudentError,
  describeStudentError,
  describeStudentWriteError,
  isCancelled,
} from '../src/features/student-scheduling/studentScheduleErrors.js';

const response = (status, code, message = 'private backend trace must not appear') => ({
  response: { status, data: { error: { code, message } } },
});

test('expired session is not misreported as a network failure', () => {
  assert.equal(classifyStudentError(response(401, 'UNAUTHENTICATED')), 'auth');
  assert.match(describeStudentError(response(401, 'UNAUTHENTICATED')), /Sign in again/);
});
test('network and timeout are distinct from deliberate cancellation', () => {
  assert.equal(classifyStudentError({ code:'ERR_NETWORK', request:{} }), 'network');
  assert.equal(classifyStudentError({ code:'ECONNABORTED' }), 'timeout');
  assert.equal(isCancelled({code:'ERR_CANCELED'}), true);
  assert.equal(isCancelled({name:'AbortError'}), true);
});
test('a remote write with unknown result never claims failure or invites duplicate submission', () => {
  for (const error of [{code:'ECONNABORTED'},{code:'ERR_NETWORK',request:{}}]) {
    assert.match(describeStudentWriteError(error,'slot-change request'), /couldn.t confirm/);
    assert.match(describeStudentWriteError(error,'slot-change request'), /don.t create duplicates/);
  }
});
test('conflicting slot request prompts for fresh state', () => {
  assert.equal(classifyStudentError(response(409,'CONFLICT')), 'conflict');
  assert.match(describeStudentError(response(409,'CONFLICT')), /Refresh/);
});
test('a forbidden action gets a useful restriction message', () => {
  assert.equal(classifyStudentError(response(403,'FORBIDDEN')), 'forbidden');
  assert.match(describeStudentError(response(403,'FORBIDDEN')), /no longer available/);
});
test('invalid data prompts review rather than a generic server error', () => {
  assert.equal(classifyStudentError(response(422,'VALIDATION_ERROR')), 'invalid');
  assert.match(describeStudentError(response(422,'VALIDATION_ERROR')), /Review your selection/);
});
test('server errors never reveal backend messages', () => {
  assert.equal(classifyStudentError(response(500,'INTERNAL_ERROR')), 'server');
  assert.doesNotMatch(describeStudentError(response(500,'INTERNAL_ERROR')), /private backend trace/);
});
test('wrapping an API failure preserves the user-facing classification', () => {
  const wrapped = new Error('Unable to load academic terms.',{cause:response(401,'UNAUTHENTICATED')});
  assert.equal(classifyStudentError(wrapped),'auth');
});
test('calendar permission failures recommend reconnection', () => {
  assert.equal(classifyStudentError(response(403,'OAUTH_SCOPE_MISSING')), 'reauthorize');
  assert.match(describeStudentError(response(403,'OAUTH_SCOPE_MISSING')), /Reconnect/);
});
test('unexpected exceptions use a safe message', () => {
  assert.match(describeStudentError(new Error('token=SECRET')), /Something went wrong/);
  assert.doesNotMatch(describeStudentError(new Error('token=SECRET')), /SECRET/);
});
