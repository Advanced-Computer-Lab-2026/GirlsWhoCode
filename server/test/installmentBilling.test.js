import test, { mock } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { createInstallmentBillingService } from '../src/services/installmentBillingService.js';
import { createExtraHoursDeferralService } from '../src/services/extraHoursDeferralService.js';
import { createExtraHoursDeferralEligibilityService } from '../src/services/extraHoursDeferralEligibilityService.js';
import { StudentInstallment } from '../src/models/StudentInstallment.js';
import { InstallmentDeferredCharge } from '../src/models/InstallmentDeferredCharge.js';
import { selectExtraHoursAuthorization } from '../src/services/advisingExtraHoursAuthorizationPolicy.js';
const id = n => String(n).repeat(24), studentId = id(2), requestId = id(1), termId = id(4);
const at = new Date('2026-11-08T10:00:00Z'), dueAt = new Date('2026-12-01T10:00:00Z');
const actor = { id: id(3), studentId, actor: 'advising_student', studentType: 'ADVISING' };
const row = overrides => ({ _id: id(5), studentId, academicTermId: termId, reference: 'TEST-TERM-INSTALLMENT', dueAt,
  currency: 'EGP', status: 'OPEN', acceptsExtraHours: true, sourceSystem: 'TEST-AUTHORITY', sourceReference: 'TEST-SOURCE',
  provisionedByUserId: actor.id, postingVersion: 0, ...overrides });
test.beforeEach(() => {
  mock.method(mongoose, 'connect', () => assert.fail('No connections'));
  mock.method(mongoose.Connection.prototype, 'openUri', () => assert.fail('No connections'));
  mock.method(mongoose, 'startSession', () => assert.fail('No live sessions'));
});
test.afterEach(() => mock.restoreAll());
function fixture({ rows = [row()], failLedger = false } = {}) {
  let state = { installments: structuredClone(rows), charges: [], ledger: [], request: {
    _id: requestId, studentId, academicTermId: termId, updatedAt: at, approvedTotalCost: 600.25,
    requestStatus: 'SUBMITTED', coordinatorDecision: 'APPROVED', paymentChoice: 'PAY_LATER', paymentChoiceConfirmedAt: at,
    settlementStatus: 'PAYMENT_PENDING', settlementOption: null, requestedHours: 1,
    requestedCourses: [{ courseId: id(8), requestedHours: 1 }],
  } };
  const matches = (r, filter) => Object.entries(filter).every(([k, v]) => v?.$gte ? r[k] >= v.$gte : String(r[k]) === String(v));
  function query(table, filter) {
    let session = null, ordered = false;
    return { sort() { ordered = true; return this; }, session(s) { session = s; return this; }, async lean() {
      const rows = (session?.state || state)[table].filter(r => matches(r, filter));
      if (ordered) rows.sort((a, b) => a.dueAt - b.dueAt || a.reference.localeCompare(b.reference));
      return structuredClone(rows[0] || null);
    } };
  }
  const installments = {
    findOne: filter => query('installments', filter),
    async updateOne(filter, _update, { session }) {
      assert.equal(session.inTransaction(), true);
      const found = session.state.installments.find(r => matches(r, filter));
      if (!found) return { modifiedCount: 0 }; found.postingVersion++; return { modifiedCount: 1 };
    },
  };
  const charges = {
    findOne: filter => query('charges', filter),
    async create(records, { session }) {
      assert.equal(session.inTransaction(), true);
      const record = new InstallmentDeferredCharge(records[0]); await record.validate();
      if (session.state.charges.some(r => r.postingKey === record.postingKey)) throw Object.assign(new Error('duplicate'), { code: 11000 });
      const stored = { ...records[0], _id: String(record._id) }; session.state.charges.push(stored); return [stored];
    },
  };
  const billing = createInstallmentBillingService({ installments, charges, now: () => at });
  let tail = Promise.resolve();
  const runTransaction = work => {
    const result = tail.then(async () => {
      const draft = structuredClone(state), session = { state: draft, inTransaction: () => true };
      const result = await work({ session,
        request: async (rid, owner) => rid === requestId && owner === studentId ? structuredClone(draft.request) : null,
        operations: async () => draft.ledger,
        async claim() { Object.assign(draft.request, { settlementStatus: 'DEFERRED_TO_NEXT_INSTALLMENT', settlementOption: 'NEXT_UNIVERSITY_INSTALLMENT' }); return true; },
        async record(record) { if (failLedger) throw new Error('ledger failed'); draft.ledger.push(record); },
      }); state = draft; return result;
    }); tail = result.catch(() => {}); return result;
  };
  return { billing, service: createExtraHoursDeferralService({ billing, runTransaction, now: () => at }), state: () => structuredClone(state),
    corruptLedger(amount) { state.ledger[0].amount = amount; },
    readService: () => createExtraHoursDeferralEligibilityService({ billing,
      requests: { findOne: () => ({ select: () => ({ lean: async () => structuredClone(state.request) }) }) },
      financialRecords: { findOne: () => ({ select: () => ({ lean: async () => structuredClone(state.ledger[0] || null) }) }), countDocuments: async () => state.ledger.length },
    }) };
}
test('next installment uses only owned, term-matching, open, accepting, non-overdue authoritative rows', async () => {
  const app = fixture({ rows: [row({ _id: id(6), reference: 'LATER', dueAt: new Date('2027-01-01') }),
    row({ _id: id(7), reference: 'FOREIGN', studentId: id(9) }), row(),
    row({ reference: 'CLOSED', status: 'CLOSED' }), row({ reference: 'OLD', dueAt: new Date('2020-01-01') }),
    row({ reference: 'OTHERTERM', academicTermId: id(9) })] });
  assert.equal((await app.billing.nextInstallment({ studentId, academicTermId: termId })).reference, 'TEST-TERM-INSTALLMENT');
});
test('integrated billing posts a real model-shaped charge, ledger and request in one synthetic transaction', async () => {
  const app = fixture();
  const readiness = await app.readService().get({ requestId, studentId });
  assert.equal(readiness.installmentAvailable, true); assert.equal(readiness.readyForConfirmation, false);
  const result = await app.service.confirm({ requestId, actor });
  assert.equal(result.amountPiasters, 60025);
  assert.equal(app.state().charges.length, 1); assert.equal(app.state().charges[0].amountPiasters, 60025);
  assert.equal(app.state().ledger[0].amount, 600.25);
  const read = await app.readService().get({ requestId, studentId });
  assert.equal(read.postingVerified, true); assert.equal(read.deferredCharge.reference, result.deferredChargeReference);
  assert.equal(selectExtraHoursAuthorization({ requests: [app.state().request], courseId: id(8), courseCreditHours: 1, selectedHours: 25, standardAllowedHours: 24 }).requestId, requestId);
});
test('missing installment and ledger failure leave all billing/request state unchanged', async () => {
  for (const options of [{ rows: [] }, { rows: [row({ status: 'CLOSED' })] }, { failLedger: true }]) {
    const app = fixture(options), before = app.state();
    await assert.rejects(app.service.confirm({ requestId, actor })); assert.deepEqual(app.state(), before);
  }
});
test('duplicate and competing confirmation produce one charge in serialized fixture', async () => {
  const app = fixture(); const results = await Promise.allSettled([app.service.confirm({ requestId, actor }), app.service.confirm({ requestId, actor })]);
  assert.equal(results.filter(r => r.status === 'fulfilled').length, 1); assert.equal(app.state().charges.length, 1);
});
test('posting without transaction or with fractional piasters rejects before any billing write', async () => {
  const app = fixture();
  await assert.rejects(app.billing.postExtraHours({}), { code: 'BILLING_TRANSACTION_REQUIRED' });
  await assert.rejects(app.billing.postExtraHours({ session: { inTransaction: () => true }, amountPiasters: 1.5 }), { code: 'BILLING_AMOUNT_INVALID' });
});
test('explicit provisioning requires authority, supplied dates and valid existing student/term', async () => {
  const creates = [];
  const billing = createInstallmentBillingService({ students: { exists: async () => true }, terms: { exists: async () => true },
    installments: { create: async data => { creates.push(data); return data; } } });
  const installment = { studentId, academicTermId: termId, reference: 'TEST-IMPORT', dueAt: dueAt.toISOString(),
    sourceSystem: 'TEST-SOURCE', sourceReference: 'TEST-ROW', acceptsExtraHours: true, currency: 'EGP' };
  await assert.rejects(billing.provision({ actor, installment }), { status: 403 });
  const admin = { actor: 'administrator', id: actor.id };
  await assert.rejects(billing.provision({ actor: admin, installment: { ...installment, dueAt: undefined } }), { status: 400 });
  await billing.provision({ actor: admin, installment });
  assert.equal(creates.length, 1); assert.deepEqual(creates[0].dueAt, dueAt);
  await new StudentInstallment(creates[0]).validate();
});
test('schemas declare duplicate-post and provenance uniqueness without creating indexes on import', () => {
  assert.ok(InstallmentDeferredCharge.schema.indexes().some(([keys, options]) => keys.postingKey && options.unique));
  assert.ok(InstallmentDeferredCharge.schema.indexes().some(([keys, options]) => keys.extraHoursRequestId && options.unique));
  assert.equal(StudentInstallment.schema.options.autoCreate, false); assert.equal(InstallmentDeferredCharge.schema.options.autoIndex, false);
});
test('schema validation rejects missing authoritative dates and invalid charge amounts', async () => {
  const invalidInstallment = new StudentInstallment({ ...row(), dueAt: undefined });
  await assert.rejects(invalidInstallment.validate());
  for (const amountPiasters of [0, -1, 1.5, Number.MAX_SAFE_INTEGER + 1]) {
    const charge = new InstallmentDeferredCharge({ studentId, installmentId: id(5), extraHoursRequestId: requestId,
      postingKey: `extra-hours:${requestId}`, amountPiasters, currency: 'EGP', status: 'OUTSTANDING' });
    await assert.rejects(charge.validate());
  }
});
test('read-back cannot verify a sub-piaster or nonnumeric ledger amount by rounding', async () => {
  const app = fixture(); await app.service.confirm({ requestId, actor });
  for (const amount of [600.254, '600.25', NaN]) {
    app.corruptLedger(amount);
    assert.equal((await app.readService().get({ requestId, studentId })).postingVerified, false);
  }
});
