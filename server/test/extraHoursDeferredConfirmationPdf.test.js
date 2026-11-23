import test from 'node:test';
import assert from 'node:assert/strict';
import { extraHoursDeferredConfirmationPdf } from '../src/services/extraHoursDeferredConfirmationPdf.js';
import { receiptPdfText } from './helpers/receiptPdfText.js';

const fixture = () => ({ status: 'AVAILABLE', downloadAvailable: true,
  documentType: 'DEFERRED_CONFIRMATION', requestId: 'a'.repeat(24),
  document: { reference: 'b'.repeat(24), amountDue: 600.25, currency: 'EGP',
    installmentReference: 'INSTALLMENT-PRIVATE-REFERENCE', deferredChargeReference: 'c'.repeat(24),
    confirmationDate: '2026-11-23T01:00:00.000Z', installmentDueDate: '2027-01-15T10:00:00.000Z' } });

test('deferral is a real PDF without private IDs and does not say paid', async () => {
  const source = fixture();
  const { filename, buffer } = await extraHoursDeferredConfirmationPdf(source);
  const text = receiptPdfText(buffer);
  assert.match(filename, /\.pdf$/); assert.match(buffer.toString('latin1'), /^%PDF-1\./);
  for (const expected of ['Installment confirmation', 'PAYMENT DEFERRED', '600.25 EGP', 'Outstanding - not yet paid'])
    assert.ok(text.includes(expected), expected);
  for (const secret of [source.requestId, source.document.reference, source.document.deferredChargeReference, source.document.installmentReference, 'PAYMENT COMPLETED'])
    assert.ok(!text.includes(secret), secret);
  assert.deepEqual((await extraHoursDeferredConfirmationPdf(source)).buffer, buffer);
});
test('unverified deferral cannot be rendered', async () => {
  await assert.rejects(extraHoursDeferredConfirmationPdf({ ...fixture(), downloadAvailable: false }));
});
