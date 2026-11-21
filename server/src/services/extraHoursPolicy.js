import { creditHourAllowance } from './advising-directory/advisingAcademicRules.js';

export const GRADUATION_POLICY_NOTE = 'Without an accepted graduation plan, the graduating-student exception is unavailable. The policy for students without accepted plans still needs TA confirmation; this does not establish their graduation status.';
export const APPLICABILITY_POLICY_NOTE = 'An accepted plan is documented one-year graduation evidence (requirement 113), but no rule establishes its current applicability. Requests needing the exception are blocked pending that clarification; no expiration period is assumed.';

export function fail(status, code, message) {
  throw Object.assign(new Error(message), { status, code });
}

export function extraHoursCourseRate(isRepeated) {
  return isRepeated
    ? { courseCategory: 'REPEATED', costPerHour: 1000 }
    : { courseCategory: 'NEW', costPerHour: 800 };
}

export function priceRequestedCourses(student, courses, requestedCourses) {
  const byId = new Map(courses.map(course => [String(course._id), course]));
  const completed = new Set(student.courseRecords.filter(r => r.status === 'completed').map(r => String(r.courseId)));
  const attempted = new Set(student.courseRecords.map(r => String(r.courseId)));
  return requestedCourses.map(item => {
    const course = byId.get(String(item.courseId));
    if (!course || !Number.isFinite(course.creditHours) || course.creditHours <= 0) fail(409, 'INVALID_COURSE', 'A requested course has no valid credit-hour value.');
    if (completed.has(String(course._id))) fail(409, 'COURSE_COMPLETED', 'A completed course cannot be requested.');
    if (!Number.isFinite(item.requestedHours) || item.requestedHours <= 0 || item.requestedHours > course.creditHours) fail(400, 'INVALID_REQUESTED_HOURS', 'Requested hours must be positive and cannot exceed the course credit hours.');
    const { courseCategory, costPerHour } = extraHoursCourseRate(attempted.has(String(course._id)));
    const calculatedCost = item.requestedHours * costPerHour;
    if (!Number.isSafeInteger(Math.round(calculatedCost * 100)) || Math.abs(calculatedCost * 100 - Math.round(calculatedCost * 100)) > 1e-6) fail(400, 'INVALID_AMOUNT', 'The requested hours do not produce an exact piaster amount.');
    return { courseId: course._id, requestedHours: item.requestedHours, courseCategory, costPerHour, calculatedCost };
  });
}

export function evaluateExtraHours({ student, requestedCourses, projectedHours, reservedHours = 0, acceptedPlan = null }) {
  const allowance = creditHourAllowance(student.currentSemester, student.gpa);
  if (!allowance) fail(409, 'ALLOWANCE_UNAVAILABLE', 'The standard credit-hour allowance cannot be determined.');
  const requestedHours = requestedCourses.reduce((total, item) => total + item.requestedHours, 0);
  const probation = allowance.probation || student.academicStanding === 'probation';
  const checks = {
    standardHours: allowance.standardHours, allowedHours: allowance.allowedHours, probation,
    requestedHours, reservedHours, projectedHours, absoluteMaximum: 34,
    acceptedPlanId: acceptedPlan ? String(acceptedPlan._id) : null,
    graduationEvidence: acceptedPlan ? 'accepted_plan_applicability_unconfirmed' : 'no_accepted_plan',
    graduationStatus: 'unconfirmed',
    policyNote: acceptedPlan ? APPLICABILITY_POLICY_NOTE : GRADUATION_POLICY_NOTE,
  };
  let code = null;
  let reason = null;
  if (probation) { code = 'PROBATION_EXTRA_HOURS_FORBIDDEN'; reason = 'Probation students cannot receive extra hours.'; }
  else if (allowance.standardHours + reservedHours + requestedHours > 34 || projectedHours > 34) { code = 'MAXIMUM_HOURS_EXCEEDED'; reason = 'Total authorized and selected hours cannot exceed 34.'; }
  else if (reservedHours + requestedHours > 3) {
    code = acceptedPlan ? 'PLAN_APPLICABILITY_UNCONFIRMED' : 'GRADUATION_EXCEPTION_UNCONFIRMED';
    reason = checks.policyNote;
  } else if (projectedHours > allowance.standardHours + reservedHours + requestedHours) {
    code = 'INSUFFICIENT_REQUESTED_HOURS'; reason = 'The requested hours do not cover the projected schedule above the standard allowance.';
  }
  return { eligible: code === null, code, reason, checks };
}

export function amountPiasters(egp) {
  if (egp == null) return null;
  const amount = Math.round(egp * 100);
  if (!Number.isFinite(egp) || egp < 0 || !Number.isSafeInteger(amount) || Math.abs(egp * 100 - amount) > 1e-6) fail(409, 'INVALID_STORED_AMOUNT', 'A stored request has an invalid monetary amount.');
  return amount;
}

const lower = value => value == null ? null : value.toLowerCase();
const reference = value => value ? String(value._id ?? value) : null;
export function presentExtraHoursHistory(request) {
  return { id: String(request._id), requestStatus: lower(request.requestStatus),
    coordinatorDecision: lower(request.coordinatorDecision), settlementStatus: lower(request.settlementStatus),
    history: (request.statusHistory ?? []).map(item => ({ eventType: lower(item.eventType),
      value: typeof item.value === 'string' ? lower(item.value) : item.value,
      changedAt: item.changedAt, note: item.note })) };
}

export function presentExtraHours(request) {
  return {
    id: String(request._id), studentId: reference(request.studentId),
    studentNumber: request.studentId?.studentNumber ?? null,
    studentName: request.studentId?.userId?.fullName ?? null,
    termId: reference(request.academicTermId),
    termLabel: request.academicTermId?.academicYear ? `${request.academicTermId.academicYear} ${request.academicTermId.season}` : null,
    requestingAdvisor: { id: reference(request.requestedByUserId), name: request.requestedByUserId?.fullName ?? null },
    requestedCourses: request.requestedCourses.map(item => ({
      courseId: reference(item.courseId), courseCode: item.courseId?.courseCode ?? null,
      name: item.courseId?.name ?? null, creditHours: item.courseId?.creditHours ?? null,
      requestedHours: item.requestedHours, courseCategory: lower(item.courseCategory),
      pricePerHourPiasters: amountPiasters(item.costPerHour), amountPiasters: amountPiasters(item.calculatedCost),
    })),
    requestedHours: request.requestedHours,
    totalAmountPiasters: amountPiasters(request.requestedCourses.reduce((sum, item) => sum + item.calculatedCost, 0)),
    approvedAmountPiasters: amountPiasters(request.approvedTotalCost), currency: 'EGP',
    eligibility: request.eligibilitySnapshot,
    requestStatus: lower(request.requestStatus), coordinatorDecision: lower(request.coordinatorDecision),
    settlementOption: lower(request.settlementOption), settlementStatus: lower(request.settlementStatus),
    paymentChoice: lower(request.paymentChoice),
    paymentReviewRequired: request.paymentReviewRequired === true,
    responseNote: request.responseNote, respondedAt: request.respondedAt, submittedAt: request.submittedAt,
    updatedAt: request.updatedAt,
    history: presentExtraHoursHistory(request).history,
  };
}
