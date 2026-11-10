import { ExtraHoursRequest } from '../models/ExtraHoursRequest.js';
import { AcademicTerm } from '../models/AcademicTerm.js';
import { Course } from '../models/Course.js';
import { ensureExtraHoursPaymentChoiceEligible } from './extraHoursPaymentChoiceService.js';

export function presentStudentExtraHours(request) {
  let choiceAvailable = false;
  try { ensureExtraHoursPaymentChoiceEligible(request); choiceAvailable = true; } catch (error) { if (error.status !== 409) throw error; }
  const approved = request.requestStatus === 'SUBMITTED' && request.coordinatorDecision === 'APPROVED';
  const amountValid = Number.isFinite(request.approvedTotalCost) && request.approvedTotalCost > 0;
  const confirmed = ['PAY_NOW', 'PAY_LATER'].includes(request.paymentChoice)
    && request.paymentChoiceConfirmedAt instanceof Date && Number.isFinite(request.paymentChoiceConfirmedAt.getTime());
  const timingConsistent = confirmed || (request.paymentChoice == null && request.paymentChoiceConfirmedAt == null);
  if (!timingConsistent) choiceAvailable = false;
  let explanation;
  if (request.paymentReviewRequired) explanation = 'Payment requires reconciliation. Extra-hours authorization is paused; do not make another payment.';
  else if (request.requestStatus !== 'SUBMITTED') explanation = `This request is ${String(request.requestStatus).toLowerCase()}; payment selection is unavailable.`;
  else if (request.coordinatorDecision === 'PENDING') explanation = 'Awaiting Coordinator approval. Payment selection is unavailable until approval and an approved cost are recorded.';
  else if (request.coordinatorDecision === 'REJECTED') explanation = 'The Coordinator rejected this request. Payment selection is unavailable.';
  else if (!approved) explanation = 'Coordinator approval is unavailable; payment selection is unavailable.';
  else if (!amountValid) explanation = 'A valid positive approved cost is missing. Payment selection is unavailable.';
  else if (!timingConsistent) explanation = 'The stored payment timing confirmation is incomplete or invalid. Payment selection requires workflow review.';
  else if (request.settlementStatus === 'DEFERRED_TO_NEXT_INSTALLMENT') explanation = 'Recorded as deferred to an installment. Open installment review to verify the outstanding charge; payment timing cannot be chosen again.';
  else if (request.settlementStatus === 'PAID') explanation = 'Recorded as paid. Another payment choice or deferral is unavailable.';
  else if (['FAILED', 'CANCELLED', 'REFUNDED'].includes(request.settlementStatus)) explanation = `Settlement is ${request.settlementStatus.toLowerCase()}. Review the recorded state; no new payment choice is available.`;
  else if (choiceAvailable && !confirmed) explanation = 'Approved and awaiting your payment choice. Choose Pay Now or Pay Later; choosing alone does not charge money or activate hours.';
  else if (confirmed) explanation = request.paymentChoice === 'PAY_LATER'
    ? 'Pay Later is already confirmed. Review the upcoming installment and deferral eligibility. Confirmation remains subject to server activation and billing checks.'
    : 'Pay Now is already confirmed. This list does not initiate immediate payment or record payment success.';
  else explanation = `Payment selection is not available in the current settlement state (${request.settlementStatus}). No approval or payment state has been changed.`;
  return {
    requestId: String(request._id), requestStatus: request.requestStatus, coordinatorDecision: request.coordinatorDecision,
    settlementStatus: request.settlementStatus, paymentChoice: request.paymentChoice ?? null,
    paymentReviewRequired: request.paymentReviewRequired === true,
    approvedAmount: request.coordinatorDecision === 'APPROVED' && amountValid ? request.approvedTotalCost : null,
    currency: 'EGP', requestedHours: request.requestedHours, submittedAt: request.submittedAt,
    term: request.academicTermId?.academicYear && request.academicTermId?.season
      ? `${request.academicTermId.academicYear} ${request.academicTermId.season}` : null,
    courses: (request.requestedCourses || []).map(item => ({ code: item.courseId?.courseCode ?? null,
      name: item.courseId?.name ?? null, requestedHours: item.requestedHours })),
    choiceAvailable, choiceConfirmed: confirmed,
    deferralReviewAvailable: approved && amountValid && confirmed && request.paymentChoice === 'PAY_LATER'
      && request.settlementStatus !== 'PAID', explanation,
  };
}

export function createStudentExtraHoursService({ requests = ExtraHoursRequest } = {}) {
  return { async list({ studentId, page = 1 }) {
    if (typeof studentId !== 'string' || !/^[a-f\d]{24}$/i.test(studentId)) throw Object.assign(new Error('An authenticated student is required.'), { status: 403 });
    const pageSize = 20, filter = { studentId };
    const [rows, total] = await Promise.all([
      requests.find(filter).select('_id academicTermId requestedCourses.courseId requestedCourses.requestedHours requestedHours submittedAt requestStatus coordinatorDecision approvedTotalCost paymentChoice paymentChoiceConfirmedAt settlementStatus paymentReviewRequired')
        .sort({ submittedAt: -1, _id: -1 }).skip((page - 1) * pageSize).limit(pageSize)
        .populate({ path: 'academicTermId', model: AcademicTerm, select: 'academicYear season' })
        .populate({ path: 'requestedCourses.courseId', model: Course, select: 'courseCode name' }).lean(),
      requests.countDocuments(filter),
    ]);
    return { items: rows.map(presentStudentExtraHours), page, pageSize, total };
  } };
}
