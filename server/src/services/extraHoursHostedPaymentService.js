import { notifyStudentEvent } from './workflowNotificationService.js';
import mongoose from 'mongoose';
import { ExtraHoursRequest } from '../models/ExtraHoursRequest.js';
import { ExtraHoursFinancialRecord } from '../models/ExtraHoursFinancialRecord.js';
import { ExtraHoursGatewayAttempt } from '../models/ExtraHoursGatewayAttempt.js';
import { ExtraHoursPaymentEvidence } from '../models/ExtraHoursPaymentEvidence.js';
import { amountPiasters } from './extraHoursPolicy.js';
import { walletPaymentIdSchema } from '../validation/extraHoursWalletPaymentSchema.js';
import {
  activateBachelorProjectAdditionalCourses,
} from "./bachelorProjectScheduleActivationService.js";
const fail = (status, code, message) => { throw Object.assign(new Error(message), { status, code }); };
const same = (a, b) => String(a) === String(b);
const id = value => walletPaymentIdSchema.safeParse(String(value)).success;
const ref = value => typeof value === 'string' && /^[\x21-\x7e]{1,200}$/.test(value);
function owner(actor) {
  if (actor?.actor !== 'advising_student' || actor.studentType !== 'ADVISING' || !id(actor.studentId) || !id(actor.id)) fail(403, 'FORBIDDEN', 'An authenticated Advising Student is required.');
}
function eligible(request) {
  if (!request) fail(404, 'REQUEST_NOT_FOUND', 'Extra-hours request unavailable.');
  if (request.paymentReviewRequired === true) fail(409, 'PAYMENT_REVIEW_REQUIRED', 'Payment requires reconciliation before further action.');
  if (request.requestStatus !== 'SUBMITTED' || request.coordinatorDecision !== 'APPROVED' || request.paymentChoice !== 'PAY_NOW'
      || !(request.paymentChoiceConfirmedAt instanceof Date) || !Number.isFinite(request.paymentChoiceConfirmedAt.getTime())) fail(409, 'PAYMENT_INELIGIBLE', 'An active approved request with confirmed Pay Now is required.');
  const amount = amountPiasters(request.approvedTotalCost);
  if (!(amount > 0) || amountPiasters(amount / 100) !== amount || !id(request.academicTermId)) fail(409, 'INVALID_APPROVED_COST', 'An exact approved EGP amount and billing term are required.');
  return amount;
}
async function transaction(work) {
  const session = await mongoose.startSession();
  try { return await session.withTransaction(() => work(session), { readConcern: { level: 'snapshot' }, writeConcern: { w: 'majority' }, readPreference: 'primary' }); }
  finally { await session.endSession(); }
}
const publicAttempt = (attempt, provider, now, checkoutAllowed = true) => ({ attemptId: String(attempt._id), status: ['PENDING', 'FAILED'].includes(attempt.status) && attempt.expiresAt <= now ? 'EXPIRED' : attempt.status,
  amountPiasters: attempt.amountPiasters, currency: attempt.currency,
  // A processed transaction may have consumed the checkout token. Failure is
  // not permission to reuse it, replace the order, or switch payment methods.
  checkoutUrl: checkoutAllowed && !attempt.reconciliationRequired && (!attempt.verifiedAt || attempt.provider === 'STRIPE') && attempt.status === 'PENDING'
    && attempt.expiresAt > now && provider?.merchantId === attempt.merchantId && provider?.isCheckoutUrl(attempt.checkoutUrl) ? attempt.checkoutUrl : null,
  transactionReference: attempt.status === 'SUCCEEDED' ? attempt.transactionReference : null,
  // This is only a UI affordance. The retry endpoint independently rechecks
  // student ownership, request eligibility, merchant and Stripe session state.
  canRetry: checkoutAllowed && attempt.provider === 'STRIPE' && !!attempt.providerOrderId
    && attempt.reconciliationRequired !== true && ['PENDING', 'FAILED', 'CANCELLED', 'EXPIRED'].includes(attempt.status),
  reconciliationRequired: attempt.reconciliationRequired === true || ['UNKNOWN', 'CREATING'].includes(attempt.status)
    || (attempt.status === 'PENDING' && attempt.expiresAt <= now),
  reconciliationReason: attempt.reconciliationReason || null });

export function createExtraHoursHostedPaymentService({ provider = null, runTransaction = transaction, now = () => new Date(),
  activateCourses = activateBachelorProjectAdditionalCourses, notifyPayment = notifyStudentEvent } = {}) {
  function requireProvider() {
    if (provider?.sandbox !== true || !ref(provider.merchantId)
        || ['create', 'isCheckoutUrl', 'inquireOrder', 'webhook'].some(name => typeof provider[name] !== 'function')) fail(503, 'GATEWAY_UNAVAILABLE', 'A sandbox payment provider is not configured.');
  }
  async function review(session, attempt, reason, transactionReference) {
    await ExtraHoursGatewayAttempt.updateOne({ _id: attempt._id }, { $set: { reconciliationRequired: true,
      reconciliationReason: reason, ...(transactionReference ? { conflictingTransactionReference: transactionReference } : {}) } }, { session });
    await ExtraHoursPaymentEvidence.updateOne({ requestId: attempt.requestId, studentId: attempt.studentId, recordId: attempt.recordId }, { $set: { blocked: true } }, { session });
    await ExtraHoursRequest.updateOne({ _id: attempt.requestId, studentId: attempt.studentId }, { $set: { paymentReviewRequired: true } }, { session });
    return { review: reason };
  }
  async function apply(proof) {
    if (!['SUCCEEDED', 'FAILED', 'CANCELLED', 'EXPIRED', 'PENDING', 'UNKNOWN'].includes(proof?.status)
        || !/^gwc-[a-f\d]{24}$/.test(proof.specialReference || '') || !ref(proof.providerOrderId)
        || !ref(proof.transactionReference) || !ref(proof.merchantId) || proof.currency !== 'EGP'
        || !Number.isSafeInteger(proof.amountPiasters) || proof.amountPiasters <= 0) fail(409, 'PROVIDER_EVIDENCE_INVALID', 'Provider evidence is incomplete.');
    const result = await runTransaction(async session => {
      const attempt = await ExtraHoursGatewayAttempt.findById(proof.specialReference.slice(4)).select('+checkoutUrl').session(session).lean();
      if (!attempt || (attempt.providerOrderId && attempt.providerOrderId !== proof.providerOrderId)
          || proof.merchantId !== attempt.merchantId
          || proof.currency !== attempt.currency) fail(409, 'PROVIDER_EVIDENCE_INVALID', 'Provider evidence does not match an owned checkout.');
      if (proof.provider === 'STRIPE' && (attempt.provider !== 'STRIPE' || proof.requestId !== String(attempt.requestId)
          || proof.studentId !== String(attempt.studentId) || proof.academicTermId !== String(attempt.academicTermId))) fail(409, 'PROVIDER_EVIDENCE_INVALID', 'Stripe binding mismatch.');
      if (proof.eventId) {
        if (attempt.processedEventIds?.includes(proof.eventId)) return { received: true };
        await ExtraHoursGatewayAttempt.updateOne({ _id: attempt._id }, { $addToSet: { processedEventIds: proof.eventId } }, { session });
      }
      if (attempt.reconciliationRequired === true) return { review: attempt.reconciliationReason || 'PAYMENT_REVIEW_REQUIRED' };
      // A partial refund may report the refunded amount rather than the original
      // total. Trusted order/merchant correlation still requires a review hold.
      if (proof.reversed === true) return review(session, attempt, 'REVERSED_PAYMENT', proof.transactionReference);
      if (proof.amountPiasters !== attempt.amountPiasters) fail(409, 'PROVIDER_EVIDENCE_INVALID', 'Provider amount does not match the approved checkout.');
      if (['FAILED', 'CANCELLED', 'EXPIRED'].includes(attempt.status)) {
        // Existing historical terminal attempts may predate the retry ledger
        // migration. Only a fresh provider-verified unpaid result can release
        // their pending ledger reservation. A late capture requires review.
        if (proof.status === 'SUCCEEDED') return review(session, attempt, 'LATE_CAPTURE', proof.transactionReference);
        if (!['FAILED', 'CANCELLED', 'EXPIRED'].includes(proof.status)) return publicAttempt(attempt, provider, now());
        const at = now();
        await ExtraHoursFinancialRecord.updateOne({ _id: attempt.recordId, studentId: attempt.studentId,
          extraHoursRequestId: attempt.requestId, status: 'PENDING', recordType: 'PAYMENT_ATTEMPT',
          settlementOption: 'PAYMENT_GATEWAY' },
          { $set: { status: proof.status === 'FAILED' ? 'FAILED' : 'CANCELLED', occurredAt: at } }, { session });
        await ExtraHoursGatewayAttempt.updateOne({ _id: attempt._id },
          { $set: { status: proof.status, verifiedAt: at, transactionReference: proof.transactionReference } }, { session });
        return publicAttempt({ ...attempt, status: proof.status, verifiedAt: at }, provider, at);
      }
      if (attempt.status === 'SUCCEEDED') {
        if (proof.status === 'SUCCEEDED' && proof.transactionReference !== attempt.transactionReference) return review(session, attempt, 'MULTIPLE_CAPTURES', proof.transactionReference);
        return publicAttempt(attempt, provider, now()); // Never downgrade success or append repeated history.
      }
      const request = await ExtraHoursRequest.findOne({ _id: attempt.requestId, studentId: attempt.studentId }).session(session).lean();
      let matches = false;
      try { matches = eligible(request) === attempt.amountPiasters && request.settlementOption === 'PAYMENT_GATEWAY'
        && request.settlementStatus === 'PAYMENT_PENDING' && same(request.academicTermId, attempt.academicTermId); } catch { /* fail closed below */ }
      if (!matches) {
        if (proof.status === 'SUCCEEDED') return review(session, attempt, 'REQUEST_CHANGED', proof.transactionReference);
        fail(409, 'PAYMENT_STATE_CONFLICT', 'The payment request requires reconciliation.');
      }
      const ledger = await ExtraHoursFinancialRecord.findOne({ _id: attempt.recordId, studentId: attempt.studentId,
        extraHoursRequestId: attempt.requestId, status: 'PENDING', settlementOption: 'PAYMENT_GATEWAY', recordType: 'PAYMENT_ATTEMPT',
        amount: attempt.amountPiasters / 100, currency: 'EGP' }).session(session).lean();
      const conflicts = await ExtraHoursFinancialRecord.countDocuments({ studentId: attempt.studentId, extraHoursRequestId: attempt.requestId,
        _id: { $ne: attempt.recordId }, recordType: { $in: ['PAYMENT_ATTEMPT', 'DEFERRED_CHARGE'] }, status: { $in: ['PENDING', 'SUCCEEDED'] } }).session(session);
      if (!ledger || conflicts) return review(session, attempt, 'EVIDENCE_MISMATCH', proof.transactionReference);
      const at = now();
      if (proof.status === 'SUCCEEDED') {
        await activateCourses({
  request,
  session,
});
        const claimed = await ExtraHoursRequest.updateOne({ _id: request._id, updatedAt: request.updatedAt, settlementStatus: 'PAYMENT_PENDING',
          settlementOption: 'PAYMENT_GATEWAY' }, { $set: { settlementStatus: 'PAID' }, $push: { statusHistory: {
          eventType: 'SETTLEMENT_STATUS', value: 'PAID', changedByUserId: attempt.initiatedBy, changedAt: at, note: 'Sandbox provider payment verified by server inquiry.' } } }, { session });
        if (claimed.modifiedCount !== 1) fail(409, 'PAYMENT_STATE_CONFLICT', 'The request changed.');
        const settled = await ExtraHoursFinancialRecord.updateOne({ _id: ledger._id, status: 'PENDING' }, { $set: {
          status: 'SUCCEEDED', transactionReference: proof.transactionReference, occurredAt: at } }, { session });
        if (settled.modifiedCount !== 1) fail(409, 'PAYMENT_STATE_CONFLICT', 'The financial record changed.');
        await ExtraHoursPaymentEvidence.create([{ studentId: attempt.studentId, requestId: attempt.requestId, academicTermId: attempt.academicTermId,
          recordId: ledger._id, amountPiasters: attempt.amountPiasters, currency: 'EGP', paymentMethod: 'PAYMENT_GATEWAY',
          transactionReference: proof.transactionReference,
          transactionKey: `${(proof.provider || 'PAYMOB').toLowerCase()}:${proof.merchantId}:${proof.transactionReference}`,
          provider: proof.provider || 'PAYMOB',
          merchantId: proof.merchantId,
          providerOrderId: proof.providerOrderId,
          verifiedAt: at }], { session });

        await notifyPayment({
          studentId: attempt.studentId,
          type: 'EXTRA_HOURS_PAYMENT_SUCCEEDED',
          message: 'Your extra-hours payment was verified and completed.',
          entityType: 'ExtraHoursRequest',
          entityId: request._id,
          eventKey: `extra-hours:${request._id}:paid`,
          session
        });
      }
      // Only a provider-verified terminal outcome releases its pending ledger
      // reservation. The request remains unpaid and eligible for a new attempt.
      if (['FAILED', 'CANCELLED', 'EXPIRED'].includes(proof.status)) {
        const ended = await ExtraHoursFinancialRecord.updateOne({ _id: ledger._id, status: 'PENDING' },
          { $set: { status: proof.status === 'FAILED' ? 'FAILED' : 'CANCELLED', occurredAt: at } }, { session });
        if (ended.modifiedCount !== 1) fail(409, 'PAYMENT_STATE_CONFLICT', 'The pending ledger changed.');
      }
      await ExtraHoursGatewayAttempt.updateOne({ _id: attempt._id }, { $set: { status: proof.status,
        providerOrderId: proof.providerOrderId, transactionReference: proof.transactionReference, verifiedAt: at } }, { session });
      return publicAttempt({ ...attempt, status: proof.status, transactionReference: proof.transactionReference, verifiedAt: at }, provider, at);
    });
    // Commit integrity holds before returning a non-2xx callback response.
    // Throwing inside the transaction would silently roll these flags back.
    if (result.review) fail(409, 'PAYMENT_REVIEW_REQUIRED', 'Provider payment requires reconciliation; do not initiate another charge.');
    return result;
  }
  return {
    async initiate({ requestId, actor, phoneNumber }) {
      owner(actor); if (!id(requestId)) fail(400, 'VALIDATION_ERROR', 'A valid request ID is required.'); requireProvider();
      // Before allowing another checkout, independently re-inquire Stripe. An
      // expired / failed / cancelled session must be verified unpaid by Stripe.
      const previous = await ExtraHoursGatewayAttempt.findOne({ requestId, studentId: actor.studentId })
        .sort({ createdAt: -1, _id: -1 }).select('+checkoutUrl').lean();
      if (previous && ['FAILED', 'CANCELLED', 'EXPIRED'].includes(previous.status)
          && !previous.reconciliationRequired && previous.providerOrderId) {
        const freshProof = await provider.inquireOrder(previous);
        if (!['FAILED', 'CANCELLED', 'EXPIRED'].includes(freshProof.status)) {
          if (freshProof.status === 'SUCCEEDED') await apply(freshProof);
          fail(409, 'PAYMENT_RECONCILIATION_REQUIRED', 'The previous Stripe checkout is not confirmed unpaid.');
        }
        await apply(freshProof);
      }
      const result = await runTransaction(async session => {
        const request = await ExtraHoursRequest.findOne({ _id: requestId, studentId: actor.studentId }).session(session).lean();
        const amount = eligible(request);
        const existing = await ExtraHoursGatewayAttempt.findOne({ requestId, studentId: actor.studentId }).sort({ createdAt: -1, _id: -1 }).select('+checkoutUrl').session(session).lean();
        if (existing && !['FAILED', 'CANCELLED', 'EXPIRED'].includes(existing.status)) {
          if (existing.amountPiasters !== amount || !same(existing.academicTermId, request.academicTermId)
              || existing.merchantId !== provider.merchantId || existing.reconciliationRequired || request.settlementOption !== 'PAYMENT_GATEWAY'
              || request.settlementStatus !== (existing.status === 'SUCCEEDED' ? 'PAID' : 'PAYMENT_PENDING')) fail(409, 'PAYMENT_STATE_CONFLICT', 'The request and checkout require reconciliation.');
          return { attempt: existing, create: provider.provider === 'STRIPE' && existing.provider === 'STRIPE'
            && ['CREATING', 'UNKNOWN'].includes(existing.status) && !existing.providerOrderId && !!existing.creationKey
            && existing.expiresAt > now() && now() - existing.createdAt < 23 * 3600000 };
        }
        const retry = existing && ['FAILED', 'CANCELLED', 'EXPIRED'].includes(existing.status)
          && existing.verifiedAt instanceof Date && !existing.reconciliationRequired && existing.providerOrderId
          && existing.merchantId === provider.merchantId && existing.amountPiasters === amount
          && same(existing.academicTermId, request.academicTermId);
        if (existing && !retry) fail(409, 'PAYMENT_STATE_CONFLICT', 'Existing checkout must be reconciled before retry.');
        if (!(retry ? ['PAYMENT_PENDING', 'FAILED', 'CANCELLED'].includes(request.settlementStatus) : request.settlementStatus === 'PAYMENT_PENDING')
            || (retry ? ![null, 'PAYMENT_GATEWAY'].includes(request.settlementOption) : request.settlementOption != null)
            || await ExtraHoursFinancialRecord.exists({ extraHoursRequestId: requestId, studentId: actor.studentId,
              recordType: { $in: ['PAYMENT_ATTEMPT', 'DEFERRED_CHARGE'] }, status: { $in: ['PENDING', 'SUCCEEDED'] } }).session(session)) fail(409, 'PAYMENT_STATE_CONFLICT', 'An existing settlement prevents checkout.');
        const at = now(), attemptId = new mongoose.Types.ObjectId(), recordId = new mongoose.Types.ObjectId();
        const claim = await ExtraHoursRequest.updateOne({ _id: request._id, updatedAt: request.updatedAt, settlementStatus: request.settlementStatus, settlementOption: request.settlementOption ?? null },
          { $set: { settlementStatus: 'PAYMENT_PENDING', settlementOption: 'PAYMENT_GATEWAY' } }, { session });
        if (claim.modifiedCount !== 1) fail(409, 'PAYMENT_STATE_CONFLICT', 'The request changed.');
        await ExtraHoursFinancialRecord.create([{ _id: recordId, studentId: actor.studentId, extraHoursRequestId: requestId,
          recordType: 'PAYMENT_ATTEMPT', status: 'PENDING', settlementOption: 'PAYMENT_GATEWAY', amount: amount / 100, currency: 'EGP', occurredAt: at }], { session });
        const [attempt] = await ExtraHoursGatewayAttempt.create([{ _id: attemptId, requestId, studentId: actor.studentId,
          academicTermId: request.academicTermId, initiatedBy: actor.id, recordId, amountPiasters: amount, currency: 'EGP',
          merchantId: provider.merchantId, provider: provider.provider || 'PAYMOB',
          creationKey: `gwc-checkout-${attemptId}`,
          status: 'CREATING', expiresAt: new Date(at.getTime() + 3600000) }], { session });
        return { attempt: attempt.toObject(), create: true };
      });
      if (result.create) {
        try {
          const names = actor.fullName?.trim().split(/\s+/) || [];
          const started = await provider.create(result.attempt, { first_name: names[0], last_name: names.slice(1).join(' '), email: actor.gucEmail, phone_number: phoneNumber });
          if (!provider.isCheckoutUrl(started.checkoutUrl) || !ref(started.providerOrderId) || (provider.provider !== 'STRIPE' && !ref(started.providerIntentionId))) fail(409, 'PROVIDER_EVIDENCE_INVALID', 'Invalid checkout response.');
          await runTransaction(async session => {
            const current = await ExtraHoursGatewayAttempt.findById(result.attempt._id).session(session).lean();
            if (!current) fail(409, 'PAYMENT_STATE_CONFLICT', 'The checkout is unavailable.');
            if (current.providerOrderId && current.providerOrderId !== started.providerOrderId) return review(session, current, 'EVIDENCE_MISMATCH');
            // A callback may already have recorded pending/failure/success. Bind
            // the returned checkout facts without erasing that verified state.
            await ExtraHoursGatewayAttempt.updateOne({ _id: current._id }, { $set: {
              providerOrderId: started.providerOrderId, providerIntentionId: started.providerIntentionId, checkoutUrl: started.checkoutUrl,
              ...(['CREATING', 'UNKNOWN'].includes(current.status) && !current.reconciliationRequired ? { status: 'PENDING' } : {}) } }, { session, runValidators: true });
          });
        } catch (error) {
          // Creation might have succeeded remotely. Persist ambiguity and
          // preserve the reservation. Stripe recovery reuses the persisted creation key.
          await ExtraHoursGatewayAttempt.updateOne({ _id: result.attempt._id, status: 'CREATING' }, { $set: { status: 'UNKNOWN' } });
          if (error.code === 'STRIPE_RECOVERY_BLOCKED') fail(409, 'STRIPE_RECOVERY_BLOCKED',
            'Stripe rejected recovery with the existing key. Operator review is required; do not start another payment.');
        }
      }
      const current = await ExtraHoursGatewayAttempt.findById(result.attempt._id).select('+checkoutUrl').lean();
      if (!current) fail(404, 'ATTEMPT_NOT_FOUND', 'Payment attempt unavailable.');
      const request = await ExtraHoursRequest.findOne({ _id: requestId, studentId: actor.studentId }).lean();
      let checkoutAllowed = false;
      try { checkoutAllowed = eligible(request) === current.amountPiasters && same(request.academicTermId, current.academicTermId)
        && request.settlementStatus === 'PAYMENT_PENDING' && request.settlementOption === 'PAYMENT_GATEWAY'; } catch { /* revoked while provider was creating */ }
      return publicAttempt(current, provider, now(), checkoutAllowed);
    },
    async retry({ requestId, actor }) {
      owner(actor); if (!id(requestId)) fail(400, 'VALIDATION_ERROR', 'A valid request ID is required.'); requireProvider();
      const attempt = await ExtraHoursGatewayAttempt.findOne({ requestId, studentId: actor.studentId })
        .sort({ createdAt: -1, _id: -1 }).select('+checkoutUrl').lean();
      if (!attempt || attempt.reconciliationRequired || attempt.merchantId !== provider.merchantId)
        fail(409, 'PAYMENT_RECONCILIATION_REQUIRED', 'Payment state requires review.');
      if (attempt.status === 'SUCCEEDED') fail(409, 'ALREADY_PAID', 'This request was already paid.');
      const request = await ExtraHoursRequest.findOne({ _id: requestId, studentId: actor.studentId }).lean();
      const due = eligible(request);
      if (!['PAYMENT_PENDING', 'FAILED', 'CANCELLED'].includes(request.settlementStatus)
          || ![null, 'PAYMENT_GATEWAY'].includes(request.settlementOption) || due !== attempt.amountPiasters
          || !same(request.academicTermId, attempt.academicTermId))
        fail(409, 'PAYMENT_STATE_CONFLICT', 'The request is not eligible for another gateway checkout.');
      if (['PENDING', 'FAILED', 'CANCELLED', 'EXPIRED'].includes(attempt.status)) {
        if (attempt.provider !== 'STRIPE' || typeof provider.expireCheckout !== 'function')
          fail(409, 'PAYMENT_RECONCILIATION_REQUIRED', 'This checkout cannot safely be cancelled.');
        // This deliberate student action closes the old session on Stripe. It
        // never uses the browser return URL as proof of cancellation.
        const state = await provider.inquireOrder(attempt);
        if (state.status === 'SUCCEEDED') {
          await apply(state);
          fail(409, 'ALREADY_PAID', 'This request has already been paid.');
        }
        if (['EXPIRED', 'FAILED', 'CANCELLED'].includes(state.status)) await apply(state);
        else if (state.status === 'PENDING') await apply(await provider.expireCheckout(attempt));
        else fail(409, 'PAYMENT_RECONCILIATION_REQUIRED', 'The previous checkout outcome is uncertain.');
      } else {
        fail(409, 'PAYMENT_RECONCILIATION_REQUIRED', 'The previous checkout outcome is unknown.');
      }
      return this.initiate({ requestId, actor });
    },
    async reconcile({ requestId, actor }) {
      owner(actor); if (!id(requestId)) fail(400, 'VALIDATION_ERROR', 'A valid request ID is required.'); requireProvider();
      const attempt = await ExtraHoursGatewayAttempt.findOne({ requestId, studentId: actor.studentId }).sort({ createdAt: -1, _id: -1 }).select('+checkoutUrl').lean();
      if (!attempt) fail(404, 'ATTEMPT_NOT_FOUND', 'Payment attempt unavailable.');
      if (attempt.reconciliationRequired) fail(409, 'PAYMENT_REVIEW_REQUIRED', 'The captured payment requires review; no replacement checkout is allowed.');
      if (attempt.merchantId !== provider.merchantId) fail(409, 'PROVIDER_EVIDENCE_INVALID', 'The checkout belongs to a different merchant configuration.');
      const request = await ExtraHoursRequest.findOne({ _id: requestId, studentId: actor.studentId }).lean();
      eligible(request);
      if (attempt.status === 'SUCCEEDED' && attempt.provider !== 'STRIPE') return publicAttempt(attempt, provider, now());
      if (!attempt.providerOrderId && attempt.provider === 'STRIPE') {
        if (['CREATING', 'UNKNOWN'].includes(attempt.status) && attempt.expiresAt > now()) return this.initiate({ requestId, actor });
        fail(409, 'PAYMENT_REVIEW_REQUIRED', 'Unknown checkout requires review; no replacement payment is allowed.');
      }
      return apply(await provider.inquireOrder(attempt));
    },
    async webhook(args) {
      requireProvider();
      const proof = await provider.webhook({ ...args, findAttempt: async ({ providerOrderId, attemptId }) => {
        if (!id(attemptId)) return null;
        const attempt = await ExtraHoursGatewayAttempt.findById(attemptId).session(null).lean();
        if (!attempt || attempt.provider !== 'STRIPE' || attempt.merchantId !== provider.merchantId
            || (providerOrderId && attempt.providerOrderId && attempt.providerOrderId !== providerOrderId)) return null;
        return attempt;
      } });
      return proof ? apply(proof) : { received: true };
    },
    publicAttempt: (attempt, checkoutAllowed = true) => publicAttempt(attempt, provider, now(), checkoutAllowed),
  };
}
