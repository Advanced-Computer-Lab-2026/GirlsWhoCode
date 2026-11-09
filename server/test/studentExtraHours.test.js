import test, { mock } from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import { User } from '../src/models/User.js';
import { Student } from '../src/models/Student.js';
import { createStudentExtraHoursService, presentStudentExtraHours } from '../src/services/studentExtraHoursService.js';
import { createStudentExtraHoursRouter } from '../src/routes/studentExtraHoursRoutes.js';

const owner = '1'.repeat(24), userId = '2'.repeat(24);
const approved = { _id: '3'.repeat(24), requestStatus: 'SUBMITTED', coordinatorDecision: 'APPROVED',
  approvedTotalCost: 600.25, requestedHours: 1, paymentChoice: null, paymentChoiceConfirmedAt: null,
  settlementStatus: 'AWAITING_PAYMENT_CHOICE', academicTermId: { academicYear: '2098/2099', season: 'WINTER' }, requestedCourses: [] };
test('request presentation uses real eligibility and explains pending, rejected, terminal and confirmed states', () => {
  assert.equal(presentStudentExtraHours(approved).choiceAvailable, true);
  for (const change of [{ coordinatorDecision: 'PENDING' }, { coordinatorDecision: 'REJECTED' }, { requestStatus: 'WITHDRAWN' },
    { approvedTotalCost: 0 }, { settlementStatus: 'NOT_STARTED' }, { settlementStatus: 'PAID' }, { settlementStatus: 'FAILED' }]) {
    const item = presentStudentExtraHours({ ...approved, ...change }); assert.equal(item.choiceAvailable, false); assert.ok(item.explanation);
  }
  const later = { ...approved, paymentChoice: 'PAY_LATER', paymentChoiceConfirmedAt: new Date(), settlementStatus: 'PAYMENT_PENDING' };
  assert.equal(presentStudentExtraHours(later).deferralReviewAvailable, true);
  assert.equal(presentStudentExtraHours({ ...later, settlementStatus: 'DEFERRED_TO_NEXT_INSTALLMENT' }).deferralReviewAvailable, true);
  assert.equal(presentStudentExtraHours({ ...later, paymentChoice: 'PAY_NOW' }).deferralReviewAvailable, false);
  assert.equal(presentStudentExtraHours({ ...later, paymentChoiceConfirmedAt: null }).choiceAvailable, false);
  assert.equal(presentStudentExtraHours({ ...later, coordinatorDecision: 'REJECTED' }).deferralReviewAvailable, false);
  assert.equal(presentStudentExtraHours({ ...approved, responseNote: 'private', studentId: owner }).responseNote, undefined);
});
test('paginated service scopes both reads to authenticated owner and exposes only safe fields', async () => {
  const filters = [], operations = [];
  const query = Object.fromEntries(['select', 'sort', 'skip', 'limit', 'populate'].map(method => [method, function (...args) { operations.push([method, ...args]); return this; }]));
  query.lean = async () => [approved];
  const service = createStudentExtraHoursService({ requests: { find(filter) { filters.push(filter); return query; }, countDocuments(filter) { filters.push(filter); return 1; } } });
  const result = await service.list({ studentId: owner, page: 2 });
  assert.deepEqual(filters, [{ studentId: owner }, { studentId: owner }]);
  assert.equal(result.items[0].requestId, approved._id);
  assert.ok(operations.some(([method, value]) => method === 'limit' && value === 20));
  assert.ok(operations.some(([method, value]) => method === 'skip' && value === 20));
  await assert.rejects(service.list({}), { status: 403 });
});
test('actual auth blocks anonymous, normal students and staff; list rejects owner injection and mutations', async t => {
  let identity = null, type = 'ADVISING', calls = 0;
  mock.method(User, 'findById', () => ({ select: () => ({ lean: async () => identity }) }));
  mock.method(Student, 'findOne', () => ({ select: () => ({ lean: async () => ({ _id: owner, studentType: type }) }) }));
  t.after(() => mock.restoreAll());
  const app = express(); app.use(express.json()); app.use((req, _res, next) => { req.session = { userId }; next(); });
  app.use('/api/student-extra-hours', createStudentExtraHoursRouter({ service: { async list(args) { calls++; assert.equal(args.studentId, owner); return { items: [] }; } } }));
  const server = app.listen(0, '127.0.0.1'); await new Promise(resolve => server.once('listening', resolve));
  t.after(() => new Promise(resolve => server.close(resolve)));
  const url = `http://127.0.0.1:${server.address().port}/api/student-extra-hours`;
  assert.equal((await fetch(url)).status, 401);
  for (const role of ['ADVISOR', 'COORDINATOR', 'ADMINISTRATOR']) {
    identity = { _id: userId, role, accountStatus: 'ACTIVE', advisorMembership: { isActive: true } };
    assert.equal((await fetch(url)).status, 403);
  }
  identity = { _id: userId, role: 'STUDENT', accountStatus: 'ACTIVE' }; type = 'NORMAL';
  assert.equal((await fetch(url)).status, 403); type = 'ADVISING';
  assert.equal((await fetch(`${url}?studentId=${owner}`)).status, 400);
  assert.equal((await fetch(`${url}?page=0`)).status, 400);
  assert.equal((await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' })).status, 404);
  assert.equal(calls, 0);
  assert.equal((await fetch(url)).status, 200); assert.equal(calls, 1);
});
