import test from 'node:test';
import assert from 'node:assert/strict';
import { createExtraHoursConfirmationService } from '../src/services/extraHoursConfirmationService.js';
import { extraHoursConfirmationDocument } from '../src/services/extraHoursConfirmationDocument.js';

const id = n => String(n).repeat(24), requestId = id(1), studentId = id(2), recordId = id(3), chargeId = id(4), installmentId = id(5), termId = id(6);
const at = new Date('2026-11-09T09:00:00Z'), due = new Date('2027-01-15T12:00:00Z');
function fixture({ paid = false, proofChange = {}, chargeChange = {}, installmentChange = {}, recordChange = {}, requestChange = {}, verifier = true } = {}) {
  const request = { _id: requestId, studentId, academicTermId: termId, requestStatus: 'SUBMITTED', coordinatorDecision: 'APPROVED',
    approvedTotalCost: 600.25, paymentChoice: paid ? 'PAY_NOW' : 'PAY_LATER', paymentChoiceConfirmedAt: at,
    settlementStatus: paid ? 'PAID' : 'DEFERRED_TO_NEXT_INSTALLMENT', settlementOption: paid ? 'WALLET' : 'NEXT_UNIVERSITY_INSTALLMENT', ...requestChange };
  const record = { _id: recordId, studentId, extraHoursRequestId: requestId, recordType: paid ? 'PAYMENT_ATTEMPT' : 'DEFERRED_CHARGE',
    status: 'SUCCEEDED', amount: 600.25, settlementOption: request.settlementOption, occurredAt: at,
    ...(paid ? { currency: 'EGP', transactionReference: 'FICTIONAL-VERIFIED-WALLET-REFERENCE' }
      : { deferredChargeReference: chargeId, installmentReference: 'FICTIONAL-INSTALLMENT', installmentDueDate: due }), ...recordChange };
  const charge = { _id: chargeId, studentId, extraHoursRequestId: requestId, installmentId, postingKey: `extra-hours:${requestId}`,
    amountPiasters: 60025, currency: 'EGP', status: 'OUTSTANDING', ...chargeChange };
  const installment = { _id: installmentId, studentId, academicTermId: termId, currency: 'EGP', reference: 'FICTIONAL-INSTALLMENT', dueAt: due, ...installmentChange };
  const session = {}, reads = [];
  const query = data => ({ select() { return this; }, session(actual) { assert.equal(actual, session); return this; }, lean: async () => structuredClone(data) });
  const service = createExtraHoursConfirmationService({ runRead: work => work(session),
    requests: { findOne(filter) { reads.push(filter); return query(request); } }, financialRecords: { find: () => query([record]) },
    charges: { findOne: () => query(charge) }, installments: { findOne: () => query(installment) },
    // Independent fictional test proof; no real Req91 integration is claimed.
    paymentVerifier: verifier ? { verify: async ({ session: actual }) => {
      assert.equal(actual, session); return { verified: true, recordId, studentId, requestId, amountPiasters: 60025,
        currency: 'EGP', paymentMethod: 'WALLET', transactionReference: 'FICTIONAL-VERIFIED-WALLET-REFERENCE', settledAt: at, ...proofChange };
    } } : null,
  });
  return { get: () => service.get({ requestId, studentId }), reads };
}

test('genuine matching deferred evidence supplies persisted currency, references and deterministic download', async () => {
  const app = fixture(), result = await app.get();
  assert.equal(result.status, 'AVAILABLE'); assert.equal(result.downloadAvailable, true);
  assert.equal(result.document.currency, 'EGP'); assert.equal(result.document.amountDue, 600.25);
  const file = extraHoursConfirmationDocument(result);
  assert.match(file.text, /DEFERRED \/ UNPAID/); assert.match(file.text, /Amount due: 600.25 EGP/);
  assert.ok(file.text.includes(chargeId)); assert.ok(file.text.includes(due.toISOString()));
  assert.deepEqual(extraHoursConfirmationDocument(await app.get()), file);
  assert.deepEqual(app.reads[0], { _id: requestId, studentId });
});

for (const options of [{ chargeChange: { currency: 'USD' } }, { chargeChange: { postingKey: 'other' } },
  { chargeChange: { amountPiasters: 60024 } }, { chargeChange: { studentId: id(9) } }, { chargeChange: { status: 'CANCELLED' } },
  { installmentChange: { academicTermId: id(9) } }, { installmentChange: { studentId: id(9) } },
  { installmentChange: { dueAt: new Date('2027-01-16') } }, { recordChange: { amount: 600.254 } },
  { recordChange: { currency: 'USD' } }, { requestChange: { approvedTotalCost: 600 } },
  { requestChange: { coordinatorDecision: 'REJECTED' } }]) {
  test(`inconsistent evidence blocks downloads: ${JSON.stringify(options)}`, async () => {
    const result = await fixture(options).get(); assert.equal(result.status, 'BLOCKED'); assert.equal(result.downloadAvailable, false); assert.equal(result.document, null);
  });
}

test('paid documents need independently verified fictional payment evidence with actual method/reference', async () => {
  const result = await fixture({ paid: true }).get();
  assert.equal(result.documentType, 'PAID_RECEIPT');
  const file = extraHoursConfirmationDocument(result);
  assert.match(file.text, /Payment method: WALLET/); assert.match(file.text, /Transaction reference: FICTIONAL-VERIFIED-WALLET-REFERENCE/);
  assert.doesNotMatch(file.text, /Related installment|UNPAID/);
  for (const options of [{ verifier: false }, { proofChange: { verified: false } }, { proofChange: { amountPiasters: 1 } },
    { proofChange: { studentId: id(9) } }, { proofChange: { requestId: id(9) } }, { proofChange: { recordId: id(9) } },
    { proofChange: { transactionReference: 'different' } }, { proofChange: { paymentMethod: 'PAYMENT_GATEWAY' } },
    { recordChange: { currency: undefined } }, { recordChange: { transactionReference: undefined } }]) {
    const blocked = await fixture({ paid: true, ...options }).get();
    assert.equal(blocked.status, 'BLOCKED'); assert.equal(blocked.downloadAvailable, false);
  }
});
