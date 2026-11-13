import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import mongoose from 'mongoose';
import { seedReq92DemoFixture } from './fixtures/req92DemoFixture.js';
import { createExtraHoursHostedPaymentService } from '../src/services/extraHoursHostedPaymentService.js';
import { activateReq91SharedStripe } from '../src/services/req91SharedStripeRuntime.js';
import { activateReq92SharedProject } from '../src/services/req92SharedProjectRuntime.js';
import { InstallmentImportAudit } from '../src/models/InstallmentImportAudit.js';
import { InstallmentDeferredCharge } from '../src/models/InstallmentDeferredCharge.js';
import { StudentInstallment } from '../src/models/StudentInstallment.js';
import { createInstallmentImportService } from '../src/services/installmentImportService.js';
import { stripeProviderFixture, fictionalStripeConfig } from './fixtures/stripeProviderFixture.js';
import { ExtraHoursGatewayAttempt } from '../src/models/ExtraHoursGatewayAttempt.js';
import { ExtraHoursPaymentEvidence } from '../src/models/ExtraHoursPaymentEvidence.js';
import { ExtraHoursFinancialRecord } from '../src/models/ExtraHoursFinancialRecord.js';
import { ExtraHoursRequest } from '../src/models/ExtraHoursRequest.js';

import { createExtraHoursConfirmationService } from '../src/services/extraHoursConfirmationService.js';
import { extraHoursPaymentVerifier } from '../src/services/extraHoursPaymentEvidenceService.js';
import { extraHoursConfirmationDocument } from '../src/services/extraHoursConfirmationDocument.js';
import { planRejectedCheckoutRecovery, applyRejectedCheckoutRecovery } from '../src/services/req91RejectedCheckoutRecovery.js';
test('Stripe mocked SDK with real disposable transactions: reservation, concurrent fulfillment, receipt and reversal hold', {
  skip: process.env.REQ92_RUN_DISPOSABLE_TESTS !== 'yes',
}, async t => {
  const database = `req92_demo_stripe_${randomUUID().replaceAll('-', '').slice(0, 20)}`;
  const testPort = Number(process.env.REQ91_STRIPE_TEST_PORT || 27099);
  assert.ok(Number.isInteger(testPort) && testPort > 0 && testPort < 65536);
  const uri = `mongodb://127.0.0.1:${testPort}/${database}?replicaSet=req92-isolated&directConnection=true`;
  await mongoose.connect(uri, { autoCreate: false, autoIndex: false });
  t.after(async () => {
    try { if (mongoose.connection.name === database && mongoose.connection.host === '127.0.0.1' && mongoose.connection.port === testPort) await mongoose.connection.dropDatabase(); }
    finally { await mongoose.disconnect(); }
  });
  const fixture = await seedReq92DemoFixture(database, { workflow: true });
  for (const model of [ExtraHoursGatewayAttempt, ExtraHoursPaymentEvidence, ExtraHoursFinancialRecord]) { await model.createCollection(); await model.createIndexes(); }
  const request = await fixture.newRequest({ paymentChoice: 'PAY_NOW', paymentChoiceConfirmedAt: new Date(), settlementStatus: 'PAYMENT_PENDING' });
  const actor = { id: String(fixture.user._id), studentId: String(fixture.profile._id), actor: 'advising_student', studentType: 'ADVISING' };
  const mock = stripeProviderFixture();
  const stripeConfig = { host: '127.0.0.1', database, requestIds: [String(request._id)], stripe: fictionalStripeConfig };
  await assert.rejects(activateReq91SharedStripe({ ...stripeConfig, database: 'wrong' }), /identity mismatch/);
  const gateway = await activateReq91SharedStripe(stripeConfig, mongoose.connection, { provider: mock.provider });
  await assert.rejects(gateway.pay({}), { code: 'WALLET_DISABLED' });
  await assert.rejects(gateway.get({requestId: String(new mongoose.Types.ObjectId()), actor}), { code: 'REQUEST_NOT_FOUND' });
  await assert.rejects(gateway.get({requestId: String(request._id), actor: {...actor,studentId:String(fixture.otherProfile._id)}}), { code: 'REQUEST_NOT_FOUND' });
  const args = { requestId: String(request._id), actor };
  await gateway.initiate(args);
  let attempt = await ExtraHoursGatewayAttempt.findOne({ requestId: request._id }).lean();
  assert.equal(attempt.provider, 'STRIPE'); assert.ok(attempt.creationKey); assert.equal(attempt.status, 'PENDING');
  const event = mock.event(mock.complete(attempt));
  await Promise.all([gateway.webhook(event), gateway.webhook(event), gateway.reconcile(args)]);
  attempt = await ExtraHoursGatewayAttempt.findById(attempt._id).lean();
  assert.equal(attempt.processedEventIds.length, 1);
  assert.equal(await ExtraHoursPaymentEvidence.countDocuments({ requestId: request._id }), 1);
  const paid = await ExtraHoursRequest.findById(request._id).lean();
  assert.equal(paid.settlementStatus, 'PAID'); assert.equal(paid.statusHistory.filter(item => item.value === 'PAID').length, 1);
  assert.equal(await ExtraHoursFinancialRecord.countDocuments({ extraHoursRequestId: request._id }), 1);
  const confirmations = createExtraHoursConfirmationService({ paymentVerifier: extraHoursPaymentVerifier });
  const receipt = await confirmations.get({ requestId: String(request._id), studentId: actor.studentId });
  assert.equal(receipt.documentType, 'PAID_RECEIPT'); assert.equal(receipt.downloadAvailable, true);
  const document = extraHoursConfirmationDocument(receipt); assert.ok(document);
  const outside = await fixture.newRequest({paymentChoice:'PAY_NOW',paymentChoiceConfirmedAt:new Date(),settlementStatus:'PAYMENT_PENDING'});
  const outsideGateway=createExtraHoursHostedPaymentService({provider:mock.provider});
  await outsideGateway.initiate({requestId:String(outside._id),actor});
  const outsideAttempt=await ExtraHoursGatewayAttempt.findOne({requestId:outside._id}).lean();
  await gateway.webhook(mock.event(mock.complete(outsideAttempt)));
  assert.equal(await ExtraHoursPaymentEvidence.countDocuments({requestId:outside._id}),0);
  assert.equal((await ExtraHoursRequest.findById(outside._id).lean()).settlementStatus,'PAYMENT_PENDING');
  // Exercise both guarded shared runtimes on the same disposable database/account.
  for (const model of [StudentInstallment, InstallmentDeferredCharge, InstallmentImportAudit]) { await model.createCollection(); await model.createIndexes(); }
  const importer = createInstallmentImportService({approvedSources:['SHARED-TEST']});
  await importer.run({actor:{actor:'administrator',id:fixture.manifest.administratorUserId},dryRun:false,manifest:{importKey:'COEXISTENCE-TEST',sourceSystem:'SHARED-TEST',verificationReference:'FICTIONAL-TEST',installments:fixture.manifest.installments.map((item,i)=>({studentId:item.studentId,academicTermId:item.academicTermId,reference:item.reference,dueAt:item.dueAt,currency:item.currency,acceptsExtraHours:item.acceptsExtraHours,sourceReference:'ROW-'+i}))}});
  const later = await fixture.newRequest({paymentChoice:'PAY_LATER',paymentChoiceConfirmedAt:new Date(),settlementStatus:'PAYMENT_PENDING'});
  await assert.rejects(activateReq91SharedStripe({...stripeConfig,requestIds:[String(later._id)]},mongoose.connection,{provider:mock.provider}),/not Pay Now/);
  const payLater = await activateReq92SharedProject({host:'127.0.0.1',database,sources:['SHARED-TEST'],imports:false,apply:false,payLater:true});
  const laterArgs={requestId:String(later._id),studentId:actor.studentId};
  assert.equal((await payLater.get(laterArgs)).confirmationEnabled,true);
  await assert.rejects(gateway.initiate({requestId:String(later._id),actor}),{code:'REQUEST_NOT_FOUND'});
  await assert.rejects(payLater.confirm({requestId:String(request._id),actor}),{code:'PAY_LATER_REQUIRED'});
  await payLater.confirm({requestId:String(later._id),actor});
  const deferred=await confirmations.get(laterArgs);
  assert.equal(deferred.documentType,'DEFERRED_CONFIRMATION');assert.equal(deferred.downloadAvailable,true);
  assert.equal((await confirmations.get({requestId:String(request._id),studentId:actor.studentId})).documentType,'PAID_RECEIPT');
  await t.test('operator recovery races commit once and reuse the existing ledger on subsequent mocked Checkout', async () => {
    const recoveryRequest = await fixture.newRequest({ paymentChoice: 'PAY_NOW', paymentChoiceConfirmedAt: new Date(), settlementStatus: 'PAYMENT_PENDING' });
    const rejectedMock = stripeProviderFixture(), originalCreate = rejectedMock.client.checkout.sessions.create;
    rejectedMock.client.checkout.sessions.create = async () => { throw Object.assign(new Error('rejected creation'), { type: 'StripeIdempotencyError', statusCode: 400 }); };
    const recoveryGateway = createExtraHoursHostedPaymentService({ provider: rejectedMock.provider });
    const recoveryArgs = { requestId: String(recoveryRequest._id), actor };
    await assert.rejects(recoveryGateway.initiate(recoveryArgs), { code: 'STRIPE_RECOVERY_BLOCKED' });
    const rejectedAttempt = await ExtraHoursGatewayAttempt.findOne({ requestId: recoveryRequest._id }).lean();
    const scope = { requestId: String(recoveryRequest._id), attemptId: String(rejectedAttempt._id), recordId: String(rejectedAttempt.recordId),
      studentId: actor.studentId, termId: String(recoveryRequest.academicTermId), accountId: rejectedMock.provider.merchantId, amountPiasters: 80000 };
    // Fixture amounts may differ from the production request; authorize its exact synthetic amount.
    scope.amountPiasters = rejectedAttempt.amountPiasters;
    const readState = async session => ({
      request: await ExtraHoursRequest.findById(recoveryRequest._id).session(session).lean(),
      attempts: await ExtraHoursGatewayAttempt.find({ requestId: recoveryRequest._id }).session(session).lean(),
      records: await ExtraHoursFinancialRecord.find({ extraHoursRequestId: recoveryRequest._id }).session(session).lean(),
      evidenceCount: await ExtraHoursPaymentEvidence.countDocuments({ requestId: recoveryRequest._id }).session(session),
    });
    const readRemote = async () => ({ accountId: scope.accountId, sessionCount: rejectedMock.sessions.size,
      paymentIntentCount: rejectedMock.intents.size, chargeCount: 0, linkedEventCount: 0 });
    const approvedPlan = planRejectedCheckoutRecovery({ scope, state: await readState(null), remote: await readRemote(), preparedAt: new Date() });
    const apply = async () => {
      const session = await mongoose.startSession();
      try { return await session.withTransaction(() => applyRejectedCheckoutRecovery({ approvedPlan, scope, readState, readRemote,
        collection: ExtraHoursGatewayAttempt.collection, session }), { readConcern: { level: 'snapshot' }, writeConcern: { w: 'majority' } }); }
      finally { await session.endSession(); }
    };
    const results = await Promise.allSettled([apply(), apply()]);
    assert.equal(results.filter(result => result.status === 'fulfilled').length, 1);
    assert.equal(results.filter(result => result.status === 'rejected').length, 1);
    const recovered = await ExtraHoursGatewayAttempt.findById(rejectedAttempt._id).lean();
    assert.equal(recovered.status, 'UNKNOWN'); assert.equal(recovered.creationKey, approvedPlan.update.creationKey);
    assert.equal(await ExtraHoursFinancialRecord.countDocuments({ extraHoursRequestId: recoveryRequest._id }), 1);
    await assert.rejects(apply(), /RECOVERY_PREFLIGHT_REFUSED/);
    rejectedMock.client.checkout.sessions.create = originalCreate;
    await recoveryGateway.reconcile(recoveryArgs);
    assert.equal(rejectedMock.sessions.size, 1);
    assert.equal(rejectedMock.calls[0].options.idempotencyKey, approvedPlan.update.creationKey);
    assert.equal(await ExtraHoursFinancialRecord.countDocuments({ extraHoursRequestId: recoveryRequest._id }), 1);
    assert.equal(await ExtraHoursPaymentEvidence.countDocuments({ requestId: recoveryRequest._id }), 0);
  });
  const refund = mock.event({ livemode: false, payment_intent: attempt.transactionReference }, 'charge.refunded');
  await assert.rejects(gateway.webhook(refund), { code: 'PAYMENT_REVIEW_REQUIRED' });
  await gateway.webhook(refund);
  assert.equal((await confirmations.get({ requestId: String(request._id), studentId: actor.studentId })).downloadAvailable, false);
  assert.equal((await ExtraHoursRequest.findById(request._id).lean()).paymentReviewRequired, true);
});
