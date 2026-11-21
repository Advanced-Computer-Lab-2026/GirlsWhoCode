import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildStudentFinancialHistoryFilter,
  studentFinancialHistorySort,
} from '../src/services/studentFinancialHistoryQuery.js';

const studentId = '1'.repeat(24);
const requestId = '2'.repeat(24);

function filter(options = {}) {
  return buildStudentFinancialHistoryFilter({ currentStudentId: studentId, ...options });
}

test('student identity always scopes the financial query', () => {
  assert.deepEqual(filter(), { studentId });
  assert.deepEqual(filter({ status: 'SUCCEEDED' }), { studentId, status: 'SUCCEEDED' });
  assert.equal(filter({ currentStudentId: '3'.repeat(24) }).studentId, '3'.repeat(24));
  assert.throws(() => buildStudentFinancialHistoryFilter({}), { code: 'STUDENT_CONTEXT_REQUIRED' });
});

test('search treats regex characters as literal and matches only references', () => {
  const result = filter({ search: '  ABC.*+(PAY)  ' });
  assert.equal(result.studentId, studentId);
  assert.deepEqual(result.$or, [
    { transactionReference: { $regex: 'ABC\\.\\*\\+\\(PAY\\)', $options: 'i' } },
    { deferredChargeReference: { $regex: 'ABC\\.\\*\\+\\(PAY\\)', $options: 'i' } },
    { installmentReference: { $regex: 'ABC\\.\\*\\+\\(PAY\\)', $options: 'i' } },
  ]);
  assert.equal(filter({ search: '    ' }).$or, undefined);
});

test('a request ID may be searched without weakening student ownership', () => {
  const result = filter({ search: requestId });
  assert.equal(result.studentId, studentId);
  assert.deepEqual(result.$or.at(-1), { extraHoursRequestId: requestId });
  assert.equal(result.$or.length, 4);
});

test('academic-term filter uses owned request IDs only, including an empty match', () => {
  assert.deepEqual(filter({ requestIdsForTerm: [requestId] }), {
    studentId,
    extraHoursRequestId: { $in: [requestId] },
  });
  assert.deepEqual(filter({ requestIdsForTerm: [] }).extraHoursRequestId, { $in: [] });
  assert.equal(filter({ requestIdsForTerm: null }).extraHoursRequestId, undefined);
});

test('record type, method and status combine with identity and search', () => {
  const result = filter({
    status: 'FAILED', settlementOption: 'PAYMENT_GATEWAY', recordType: 'PAYMENT_ATTEMPT',
    search: 'PAY-42',
  });
  assert.equal(result.studentId, studentId);
  assert.equal(result.status, 'FAILED');
  assert.equal(result.settlementOption, 'PAYMENT_GATEWAY');
  assert.equal(result.recordType, 'PAYMENT_ATTEMPT');
  assert.equal(result.$or.length, 3);
});

test('date filters use the established Cairo-local financial-history semantics', () => {
  const result = filter({ fromDate: '2026-11-01', toDate: '2026-11-18' });
  assert.equal(result.studentId, studentId);
  const [after, before] = result.$expr.$and;
  assert.equal(after.$gte[0].$dateToString.timezone, 'Africa/Cairo');
  assert.equal(after.$gte[1], '2026-11-01');
  assert.equal(before.$lte[1], '2026-11-18');
  assert.equal(filter({ fromDate: '2026-11-01' }).$expr.$and.length, 1);
  assert.equal(filter({ toDate: '2026-11-18' }).$expr.$and.length, 1);
});

test('invalid calendar dates and inverted ranges fail before a database query', () => {
  for (const fromDate of ['2026-02-30', '2026-00-01', 'yesterday', '2026-5-01']) {
    assert.throws(() => filter({ fromDate }), { status: 400, code: 'INVALID_FROM_DATE' });
  }
  assert.throws(() => filter({ toDate: '2026-11-31' }), { code: 'INVALID_TO_DATE' });
  assert.throws(() => filter({ fromDate: '2026-11-18', toDate: '2026-11-01' }), {
    code: 'INVALID_DATE_RANGE',
  });
});

test('date and amount sorting are deterministic with unique-id tie breakers', () => {
  assert.deepEqual(studentFinancialHistorySort(), { occurredAt: -1, _id: -1 });
  assert.deepEqual(studentFinancialHistorySort('date', 'asc'), { occurredAt: 1, _id: 1 });
  assert.deepEqual(studentFinancialHistorySort('amount', 'desc'), {
    amount: -1, occurredAt: -1, _id: -1,
  });
  assert.deepEqual(studentFinancialHistorySort('amount', 'asc'), {
    amount: 1, occurredAt: -1, _id: -1,
  });
  assert.throws(() => studentFinancialHistorySort('studentId', 'desc'), { code: 'INVALID_SORT' });
  assert.throws(() => studentFinancialHistorySort('date', 'reverse'), { code: 'INVALID_SORT' });
});
