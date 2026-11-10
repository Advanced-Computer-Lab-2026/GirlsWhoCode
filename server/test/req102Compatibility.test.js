import test from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { InstallmentDeferredCharge } from '../src/models/InstallmentDeferredCharge.js';
import { reverseFinancialRecordSchema } from '../src/validation/extraHoursFinancialSchemas.js';

test('Req102 charge schema accepts existing CANCELLED metadata and preserves OUTSTANDING defaults', async () => {
  const base = { studentId: new mongoose.Types.ObjectId(), installmentId: new mongoose.Types.ObjectId(),
    extraHoursRequestId: new mongoose.Types.ObjectId(), postingKey: 'test', amountPiasters: 80000, currency: 'EGP' };
  const outstanding = new InstallmentDeferredCharge({ ...base, status: 'OUTSTANDING' });
  await outstanding.validate(); assert.equal(outstanding.cancelledAt, null);
  const at = new Date(), by = new mongoose.Types.ObjectId();
  const cancelled = new InstallmentDeferredCharge({ ...base, status: 'CANCELLED', cancelledAt: at,
    cancelledByUserId: by, cancellationReason: 'Approved fictional cancellation' });
  await cancelled.validate(); assert.equal(cancelled.cancelledAt.getTime(), at.getTime());
  assert.equal(String(cancelled.cancelledByUserId), String(by));
  assert.equal(cancelled.cancellationReason, 'Approved fictional cancellation');
  await assert.rejects(new InstallmentDeferredCharge({ ...base, status: 'REOPENED' }).validate());
  assert.equal(InstallmentDeferredCharge.schema.options.autoCreate, false);
  assert.equal(InstallmentDeferredCharge.schema.options.autoIndex, false);
  assert.ok(InstallmentDeferredCharge.schema.indexes().some(([key, options]) => key.extraHoursRequestId && options.unique));
  assert.ok(InstallmentDeferredCharge.schema.indexes().some(([key, options]) => key.postingKey && options.unique));
});
test('Req102 reversal command keeps strict envelope and bounded reason', () => {
  const body = { params: { recordId: '1'.repeat(24) }, query: {}, body: { reason: 'Approved cancellation' } };
  assert.equal(reverseFinancialRecordSchema.safeParse(body).success, true);
  for (const recordId of ['bad', '', 'z'.repeat(24)]) assert.equal(reverseFinancialRecordSchema.safeParse({ ...body, params: { recordId } }).success, false);
  for (const change of [{ reason: '' }, { reason: 'x'.repeat(501) }, { reason: 'valid', actor: 'administrator' }]) {
    assert.equal(reverseFinancialRecordSchema.safeParse({ ...body, body: change }).success, false);
  }
});
