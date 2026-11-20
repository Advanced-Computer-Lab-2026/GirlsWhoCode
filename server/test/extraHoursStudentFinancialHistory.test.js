import test, { mock } from 'node:test';
import assert from 'node:assert/strict';
import { myFinancialHistorySchema } from '../src/validation/extraHoursFinancialSchemas.js';
import { listMyExtraHoursFinancialHistory } from '../src/services/extraHoursFinancialService.js';
import { ExtraHoursFinancialRecord } from '../src/models/ExtraHoursFinancialRecord.js';
import { ExtraHoursRequest } from '../src/models/ExtraHoursRequest.js';

const studentId = '1'.repeat(24);
const otherStudent = '2'.repeat(24);
const termId = '3'.repeat(24);
const requestId = '4'.repeat(24);
const recordId = '5'.repeat(24);
const occurredAt = new Date('2026-11-18T12:00:00Z');

test.afterEach(() => mock.restoreAll());

function query(source, operations) {
  const chain = {};
  for (const name of ['sort', 'skip', 'limit', 'select', 'populate']) {
    chain[name] = (...args) => { operations.push([name, ...args]); return chain; };
  }
  chain.lean = async () => source;
  return chain;
}

test('student query schema enforces a narrow validated contract', () => {
  const parsed = myFinancialHistorySchema.parse({ params: {}, body: {}, query: {
    page: '2', pageSize: '25', search: ' PAY- ', recordType: 'REFUND',
    settlementOption: 'WALLET', status: 'SUCCEEDED', academicTermId: termId,
    fromDate: '2026-11-01', toDate: '2026-11-18', sortBy: 'amount', sortOrder: 'asc',
  } }).query;
  assert.equal(parsed.page, 2);
  assert.equal(parsed.pageSize, 25);
  assert.equal(parsed.search, 'PAY-');
  assert.equal(parsed.academicTermId, termId);
  assert.equal(parsed.sortBy, 'amount');
  assert.equal(myFinancialHistorySchema.safeParse({ params: {}, body: {}, query: {
    studentId: otherStudent,
  } }).success, false);
  assert.equal(myFinancialHistorySchema.safeParse({ params: {}, body: {}, query: {
    sortBy: 'studentId',
  } }).success, false);
  assert.equal(myFinancialHistorySchema.safeParse({ params: {}, body: {}, query: {
    academicTermId: 'not-an-object-id',
  } }).success, false);
  assert.equal(myFinancialHistorySchema.safeParse({ params: {}, body: {}, query: {
    search: 'x'.repeat(101),
  } }).success, false);
});

test('student financial history applies OWN student ID before filtering, sorting and pagination', async () => {
  const calls = { financial: [], count: [], requests: [], operations: [], termOperations: [] };
  const record = {
    _id: recordId, extraHoursRequestId: requestId,
    recordType: 'PAYMENT_ATTEMPT', settlementOption: 'PAYMENT_GATEWAY',
    amount: 900, status: 'SUCCEEDED', occurredAt, transactionReference: 'PAY-900',
  };
  mock.method(ExtraHoursFinancialRecord, 'find', (filter) => {
    calls.financial.push(filter);
    return query([record], calls.operations);
  });
  mock.method(ExtraHoursFinancialRecord, 'countDocuments', async (filter) => {
    calls.count.push(filter); return 23;
  });
  mock.method(ExtraHoursRequest, 'find', (filter) => {
    calls.requests.push(filter);
    const isForTerm = Object.hasOwn(filter, 'academicTermId');
    return query(isForTerm
      ? [{ _id: requestId }]
      : [{ _id: requestId, academicTermId: { _id: termId, academicYear: '2026/2027', season: 'WINTER' } }],
      calls.termOperations);
  });

  const result = await listMyExtraHoursFinancialHistory({
    actor: 'advising_student', currentStudentId: studentId,
    page: 2, pageSize: 5, search: 'PAY', academicTermId: termId,
    status: 'SUCCEEDED', settlementOption: 'PAYMENT_GATEWAY',
    sortBy: 'amount', sortOrder: 'asc',
  });
  assert.equal(calls.requests.length, 2);
  assert.equal(calls.requests[0].studentId, studentId);
  assert.equal(calls.requests[0].academicTermId, termId);
  assert.equal(calls.requests[1].studentId, studentId);
  assert.deepEqual(calls.requests[1]._id, { $in: [requestId] });
  assert.equal(calls.financial[0].studentId, studentId);
  assert.deepEqual(calls.financial[0].extraHoursRequestId, { $in: [requestId] });
  assert.deepEqual(calls.count[0], calls.financial[0]);
  assert.ok(calls.financial[0].$or);
  assert.deepEqual(calls.operations.find(([name]) => name === 'sort')[1], {
    amount: 1, occurredAt: -1, _id: -1,
  });
  assert.equal(calls.operations.find(([name]) => name === 'skip')[1], 5);
  assert.equal(calls.operations.find(([name]) => name === 'limit')[1], 5);
  assert.deepEqual(result.pagination, { page: 2, pageSize: 5, total: 23, totalPages: 5 });
  assert.equal(result.records[0].extraHoursRequestId, requestId);
  assert.deepEqual(result.records[0].academicTerm, {
    id: termId, academicYear: '2026/2027', season: 'WINTER',
  });
});

test('no other role may query a student history or trigger database reads', async () => {
  mock.method(ExtraHoursFinancialRecord, 'find', () => assert.fail('Forbidden request read the DB'));
  mock.method(ExtraHoursRequest, 'find', () => assert.fail('Forbidden request read term data'));
  for (const actor of ['coordinator', 'administrator', 'advisor', 'normal_student']) {
    await assert.rejects(listMyExtraHoursFinancialHistory({ actor, currentStudentId: studentId }), {
      status: 403, code: 'FORBIDDEN',
    });
  }
  await assert.rejects(listMyExtraHoursFinancialHistory({ actor: 'advising_student' }), {
    status: 403, code: 'STUDENT_CONTEXT_REQUIRED',
  });
});

test('a term with no owned requests returns zero records without relaxing identity', async () => {
  const seen = [];
  mock.method(ExtraHoursRequest, 'find', (filter) => {
    seen.push(filter); return query([], []);
  });
  mock.method(ExtraHoursFinancialRecord, 'find', (filter) => {
    seen.push(filter); return query([], []);
  });
  mock.method(ExtraHoursFinancialRecord, 'countDocuments', async (filter) => {
    seen.push(filter); return 0;
  });
  const result = await listMyExtraHoursFinancialHistory({
    actor: 'advising_student', currentStudentId: studentId, academicTermId: termId,
  });
  assert.equal(seen[0].studentId, studentId);
  assert.equal(seen[1].studentId, studentId);
  assert.deepEqual(seen[1].extraHoursRequestId, { $in: [] });
  assert.equal(result.records.length, 0);
  assert.equal(result.pagination.totalPages, 0);
});
