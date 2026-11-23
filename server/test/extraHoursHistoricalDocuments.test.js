import test from 'node:test';
import assert from 'node:assert/strict';
import { createExtraHoursHistoricalDocumentService } from '../src/services/extraHoursHistoricalDocumentService.js';
import { extraHoursHistoricalDocumentPdf } from '../src/services/extraHoursHistoricalDocumentPdf.js';
import { receiptPdfText } from './helpers/receiptPdfText.js';

const id = n => n.repeat(24);
const requestId = id('1'), studentId = id('2'), paymentId = id('3'), refundId = id('4');
const paidAt = new Date('2026-01-03T10:00:00.000Z');
const refundedAt = new Date('2026-01-05T10:00:00.000Z');
function fixture({ withRefund = true, verified = true, badRefund = {}, badProof = {}, otherStudent = false } = {}) {
  const request = { _id: requestId, studentId, academicTermId: id('5'), settlementStatus: 'REFUNDED' };
  const payment = { _id: paymentId, studentId, extraHoursRequestId: requestId, recordType: 'PAYMENT_ATTEMPT',
    status: 'SUCCEEDED', settlementOption: 'PAYMENT_GATEWAY', amount: 1600, currency: 'EGP',
    transactionReference: 'TEST-PAID-1', occurredAt: paidAt };
  const refund = { _id: refundId, studentId, extraHoursRequestId: requestId, recordType: 'REFUND',
    status: 'SUCCEEDED', settlementOption: 'PAYMENT_GATEWAY', amount: 1600, currency: 'EGP',
    transactionReference: 'TEST-REFUND-1', occurredAt: refundedAt, reversesRecordId: paymentId, ...badRefund };
  const session = {};
  const query = data => ({ select() { return this; }, session(s) { assert.equal(s, session); return this; },
    lean: async () => structuredClone(data) });
  const service = createExtraHoursHistoricalDocumentService({ runRead: f => f(session),
    requests: { findOne(filter) { assert.equal(filter.studentId, otherStudent ? id('9') : studentId);
      return query(otherStudent ? null : request); } },
    financialRecords: { find(filter) { assert.equal(filter.studentId, otherStudent ? id('9') : studentId);
      return query(withRefund ? [payment, refund] : [payment]); } },
    paymentVerifier: { verifyHistorical: async ({ record, request: req, session: s }) => {
      assert.equal(s, session); assert.equal(record._id, paymentId); assert.equal(req._id, requestId);
      return verified ? { verified: true, recordId: paymentId, studentId, requestId,
        currency: 'EGP', amountPiasters: 160000, paymentMethod: 'PAYMENT_GATEWAY',
        transactionReference: 'TEST-PAID-1', settledAt: paidAt, ...badProof } : null;
    } },
  });
  return idValue => service.get({ requestId, recordId: idValue, studentId: otherStudent ? id('9') : studentId });
}

test('historical paid receipt identifies refunded payment rather than claiming current PAID', async () => {
  const event = await fixture()(paymentId);
  assert.equal(event.status, 'AVAILABLE'); assert.equal(event.documentType, 'HISTORICAL_PAID_RECEIPT');
  assert.equal(event.document.refunded, true); assert.equal(event.document.refundDate, refundedAt.toISOString());
  const pdf = await extraHoursHistoricalDocumentPdf(event);
  const text = receiptPdfText(pdf.buffer);
  for (const value of ['Refunded on', '1600.00 EGP', 'Online payment']) assert.ok(text.includes(value), value);
  for (const sensitive of [requestId, paymentId, refundId, 'TEST-PAID-1', 'TEST-REFUND-1']) assert.ok(!text.includes(sensitive), sensitive);
 assert.deepEqual((await extraHoursHistoricalDocumentPdf(event)).buffer, pdf.buffer);
});
test('completed refund generates separate refund confirmation without stored document', async () => {
  const event = await fixture()(refundId);
  assert.equal(event.status, 'AVAILABLE'); assert.equal(event.documentType, 'REFUND_CONFIRMATION');
  const pdf = await extraHoursHistoricalDocumentPdf(event);
  assert.match(pdf.filename, /refund/); assert.match(receiptPdfText(pdf.buffer), /REFUND COMPLETED/);
  assert.match(receiptPdfText(pdf.buffer), /The completed refund was credited to the student wallet/);
});
test('unrefunded verified payment retains a paid receipt', async () => {
  const event = await fixture({ withRefund: false })(paymentId);
  assert.equal(event.status, 'AVAILABLE'); assert.equal(event.document.refunded, false);
  assert.match(receiptPdfText((await extraHoursHistoricalDocumentPdf(event)).buffer), /PAYMENT COMPLETED/);
});
for (const options of [{ verified: false }, { badProof: { amountPiasters: 1 } },
  { badProof: { transactionReference: 'WRONG' } }, { badRefund: { amount: 50 } },
  { badRefund: { reversesRecordId: id('7') } }]) {
  test(`unverified/inconsistent history never creates false PDF ${JSON.stringify(options)}`, async () => {
    assert.equal((await fixture(options)(paymentId)).downloadAvailable, false);
  });
}
test('cannot read another student’s payment', async () => {
  await assert.rejects(fixture({ otherStudent: true })(paymentId), { status: 404, code: 'REQUEST_NOT_FOUND' });
});
test('unknown record is not downloadable', async () => {
  assert.equal((await fixture()(id('8'))).downloadAvailable, false);
});
