import { notifyCoordinatorAction, notifyStudentEvent } from './workflowNotificationService.js';
import mongoose from 'mongoose';
import { ExtraHoursRequest } from '../models/ExtraHoursRequest.js';
import { Student } from '../models/Student.js';
import { User } from '../models/User.js';
import { AcademicTerm } from '../models/AcademicTerm.js';
import { CourseOffering } from '../models/CourseOffering.js';
import { Schedule } from '../models/Schedule.js';
import { GraduationPlan } from '../models/graduationPlan.js';
import { eligibleOtherCourses } from './advisingEligibilityPolicy.js';
import { evaluateExtraHours, priceRequestedCourses, presentExtraHours, presentExtraHoursHistory, fail } from './extraHoursPolicy.js';
import {
  validateBachelorProjectSelection,
} from "./bachelorProjectPolicy.js";

const sid = value => String(value?._id ?? value);
const populated = query => query
  .populate({ path: 'studentId', select: 'studentNumber userId', populate: { path: 'userId', select: 'fullName' } })
  .populate('requestedByUserId', 'fullName')
  .populate('academicTermId', 'academicYear season')
  .populate('requestedCourses.courseId', 'courseCode name creditHours');

export function authorizeExtraHours(actor, action, request = null) {
  if (action === 'create' || action === 'context' || action === 'withdraw') {
    if (actor.actor !== 'advisor') fail(403, 'FORBIDDEN', 'Advisor access is required.');
  } else if (action === 'decision' || action === 'options') {
    if (actor.actor !== 'coordinator') fail(403, 'FORBIDDEN', 'Coordinator access is required.');
  } else if (!['advisor', 'coordinator', 'advising_student'].includes(actor.actor)) {
    fail(403, 'FORBIDDEN', 'Extra-hours access is not permitted.');
  }
  if (request && actor.actor === 'advising_student' &&
      (sid(request.studentId) !== actor.studentId || (action !== 'history' && request.coordinatorDecision !== 'APPROVED'))) {
    fail(404, 'REQUEST_NOT_FOUND', 'Approved request not found.');
  }
  if (request && actor.actor === 'advisor' && sid(request.requestedByUserId) !== actor.id) fail(404, 'REQUEST_NOT_FOUND', 'Request not found.');
}

// Factory injection follows the existing isolated service-test pattern. No DB is
// connected by importing this module.
export function createExtraHoursService({ models = { ExtraHoursRequest, Student, User, AcademicTerm, CourseOffering, Schedule, GraduationPlan }, startSession = () => mongoose.startSession(), notifyAction = notifyCoordinatorAction, notifyStudent = notifyStudentEvent } = {}) {
  const { ExtraHoursRequest: Requests, Student: Students, User: Users, AcademicTerm: Terms, CourseOffering: Offerings, Schedule: Schedules, GraduationPlan: Plans } = models;

  async function transaction(work) {
    const session = await startSession();
    try {
      let result;
      await session.withTransaction(async () => { result = await work(session); });
      return result;
    } finally { await session.endSession(); }
  }

  async function loadContext(studentId, termId, session = null) {
    const student = await Students.findById(studentId).session(session).lean();
    if (!student || student.studentType !== 'ADVISING') fail(404, 'STUDENT_NOT_FOUND', 'Advising student not found.');
    const term = await Terms.findById(termId).session(session).lean();
    if (!term) fail(404, 'TERM_NOT_FOUND', 'Academic term not found.');
    const schedule = await Schedules.findOne({ studentId, academicTermId: termId, scheduleType: 'ADVISING' }).session(session).lean();
    if (!schedule) fail(409, 'ADVISING_DRAFT_REQUIRED', 'Create an advising draft for the selected term first.');
    if (schedule.state !== 'DRAFT') fail(409, 'DRAFT_NOT_EDITABLE', 'Extra-hours requests require an editable advising draft.');
    const offerings = await Offerings.find({ academicTermId: termId })
      .populate('courseId').session(session).lean();
    const offeringMap = new Map(offerings.map(item => [sid(item), item]));
    const selected = new Map();
    for (const item of schedule.courseAssignments) {
      const course = offeringMap.get(sid(item.courseOfferingId))?.courseId;
      if (!course || !Number.isFinite(course.creditHours) || course.creditHours <= 0) fail(409, 'INVALID_SCHEDULE_COURSE', 'A draft course has missing or invalid credit hours.');
      selected.set(sid(course), course);
    }
    const acceptedPlan = await Plans.findOne({ studentId, status: 'ACCEPTED', coordinatorDecision: 'ACCEPTED' }).session(session).lean();
    const activeRequests = await Requests.find({ studentId, academicTermId: termId, requestStatus: 'SUBMITTED',
      coordinatorDecision: { $in: ['PENDING', 'APPROVED'] }, settlementStatus: { $nin: ['CANCELLED', 'REFUNDED'] },
    }).session(session).lean();
    const eligible = eligibleOtherCourses({ student, term, offerings });
    const eligibleIds = new Set(eligible.map(item => item.courseId));
    const courses = [...new Map(offerings.filter(item => item.isPublished && item.courseId && eligibleIds.has(sid(item.courseId)))
      .map(item => [sid(item.courseId), item.courseId])).values()];
    return { student, term, schedule, courses, selected, acceptedPlan, activeRequests };
  }

  function prepare(context, requestedCourses, excludeRequestId = null) {
    const active = context.activeRequests.filter(item => sid(item) !== excludeRequestId);
    const reservedHours = active.reduce((sum, item) => sum + item.requestedHours, 0);
    if (!Number.isFinite(reservedHours) || reservedHours < 0) fail(409, 'INVALID_RESERVED_HOURS', 'Existing extra-hours reservations need review.');
    const reservedCourses = new Set(active.flatMap(item => item.requestedCourses.map(course => sid(course.courseId))));
    if (requestedCourses.some(item => reservedCourses.has(item.courseId))) fail(409, 'COURSE_ALREADY_REQUESTED', 'A selected course already belongs to an active extra-hours request for this term.');
    const priced = priceRequestedCourses(context.student, context.courses, requestedCourses);
    const projected = new Map(context.selected);
    for (const item of active.flatMap(request => request.requestedCourses)) {
      const course = context.courses.find(c => sid(c) === sid(item.courseId)) ?? projected.get(sid(item.courseId));
      if (!course) fail(409, 'EXISTING_REQUEST_NEEDS_REVIEW', 'An active request references a course that is no longer eligible.');
      projected.set(sid(course), course);
    }
    for (const item of priced) projected.set(sid(item.courseId), context.courses.find(c => sid(c) === sid(item.courseId)));
    const projectedHours = [...projected.values()].reduce((sum, course) => sum + course.creditHours, 0);
    const eligibility = evaluateExtraHours({ student: context.student, requestedCourses: priced, projectedHours, reservedHours, acceptedPlan: context.acceptedPlan });
    if (!eligibility.eligible) fail(409, eligibility.code, eligibility.reason);
    return { requestedCourses: priced, requestedHours: priced.reduce((sum, item) => sum + item.requestedHours, 0),
      eligibilitySnapshot: { eligible: true, checks: eligibility.checks } };
  }


async function prepareBachelorProjectApproval(
  context,
  request,
  session,
) {
  const checks = request.eligibilitySnapshot?.checks;

  if (checks?.source !== "BACHELOR_PROJECT") {
    fail(
      409,
      "INVALID_REQUEST_SOURCE",
      "This is not a Bachelor Project request.",
    );
  }

  const offeringIds = checks.selectedOfferingIds ?? [];

  if (
    !Array.isArray(offeringIds) ||
    offeringIds.length === 0 ||
    offeringIds.length > 4 ||
    new Set(offeringIds.map(String)).size !== offeringIds.length
  ) {
    fail(
      409,
      "INVALID_PROJECT_COURSES",
      "Invalid Bachelor Project course selection.",
    );
  }

  const offerings = await Offerings.find({
  _id: { $in: offeringIds },
  academicTermId: context.term._id,
  isPublished: true,
})
  .populate("courseId")
  .session(session)
  .lean();

  if (offerings.length !== offeringIds.length) {
    fail(
      409,
      "PROJECT_OFFERINGS_CHANGED",
      "One or more project course offerings are unavailable.",
    );
  }

  const courses = offerings.map(
    (offering) => offering.courseId
  );

  if (courses.some((course) => !course)) {
    fail(
      409,
      "PROJECT_COURSE_MISSING",
      "An additional course no longer exists.",
    );
  }

  const validation = validateBachelorProjectSelection({
    eligible: true,
    season: context.term.season,
    additionalCourses: courses,
  });

  if (!validation.valid) {
    fail(
      409,
      "INVALID_PROJECT_SELECTION",
      validation.errors.join(" "),
    );
  }

  const requestedIds = new Set(
    request.requestedCourses.map(
      (item) => sid(item.courseId)
    )
  );

  if (
    requestedIds.size !== courses.length ||
    courses.some(
      (course) => !requestedIds.has(sid(course))
    )
  ) {
    fail(
      409,
      "PROJECT_REQUEST_MISMATCH",
      "Requested courses do not match the selected offerings.",
    );
  }

  const otherRequests = context.activeRequests.filter(
    (item) => sid(item) !== sid(request)
  );

  const reservedCourseIds = new Set(
    otherRequests.flatMap((item) =>
      item.requestedCourses.map(
        (course) => sid(course.courseId)
      )
    )
  );

  if (
    courses.some(
      (course) => reservedCourseIds.has(sid(course))
    )
  ) {
    fail(
      409,
      "COURSE_ALREADY_REQUESTED",
      "An additional course belongs to another active request.",
    );
  }

  const priced = priceRequestedCourses(
    context.student,
    courses,
    request.requestedCourses.map((item) => ({
      courseId: sid(item.courseId),
      requestedHours: item.requestedHours,
    })),
  );

  const requestedHours = priced.reduce(
    (sum, item) => sum + item.requestedHours,
    0
  );

  if (
    priced.some((item, index) => {
      const original = request.requestedCourses[index];

      return (
        sid(item.courseId) !== sid(original.courseId) ||
        item.courseCategory !== original.courseCategory ||
        item.costPerHour !== original.costPerHour ||
        item.calculatedCost !== original.calculatedCost
      );
    }) ||
    requestedHours !== request.requestedHours
  ) {
    fail(
      409,
      "REQUEST_PRICE_CHANGED",
      "Course prices or categories changed. Submit a new request.",
    );
  }

  return {
    requestedCourses: priced,
    requestedHours,
    eligibilitySnapshot: {
      eligible: true,
      checks: {
        ...checks,
        additionalCourseCount: courses.length,
      },
    },
  };
}

  // All feature mutations acquire the same per-student write lock. This prevents
  // concurrent inserts from independently consuming the three-hour allowance.
  // Only updatedAt is touched; academic/workflow/schedule fields are preserved.
  async function lockStudent(student, session) {
    const filter = { _id: student._id };
    let nextUpdatedAt;
    if (student.updatedAt === undefined) {
      // Legacy records may predate timestamps. Initialize a version only if
      // it is still absent; never turn an absent value into Invalid Date.
      filter.updatedAt = { $exists: false };
      nextUpdatedAt = new Date();
    } else {
      const previous = student.updatedAt;
      if (!(previous instanceof Date) || !Number.isFinite(previous.getTime()) || previous.getTime() >= 8640000000000000) {
        fail(409, 'STUDENT_VERSION_INVALID', 'The student record has invalid version information. Ask an Administrator to review it before submitting or deciding this request.');
      }
      filter.updatedAt = previous;
      nextUpdatedAt = new Date(Math.max(Date.now(), previous.getTime() + 1));
    }
    const result = await Students.updateOne(filter,
      { $set: { updatedAt: nextUpdatedAt } }, { session, timestamps: false });
    if (result.matchedCount !== 1) fail(409, 'STUDENT_CHANGED', 'The student record changed. Reload and try again.');
  }

  return {
    async context({ studentId, termId }, actor) {
      authorizeExtraHours(actor, 'context');
      const context = await loadContext(studentId, termId);
      if (sid(context.student.assignedAdvisorId) !== actor.id) fail(403, 'ASSIGNED_ADVISOR_REQUIRED', 'Only the assigned Advisor may request extra hours.');
      const user = await Users.findById(context.student.userId).select('fullName').lean();
      const reservedIds = new Set(context.activeRequests.flatMap(item => item.requestedCourses.map(course => sid(course.courseId))));
      const eligibility = evaluateExtraHours({ student: context.student, requestedCourses: [], projectedHours: [...context.selected.values()].reduce((sum, c) => sum + c.creditHours, 0), acceptedPlan: context.acceptedPlan,
        reservedHours: context.activeRequests.reduce((sum, item) => sum + item.requestedHours, 0) });
      return { studentId, studentNumber: context.student.studentNumber, studentName: user?.fullName ?? null,
        termId, termLabel: `${context.term.academicYear} ${context.term.season}`, eligibility,
        courses: context.courses.filter(c => !reservedIds.has(sid(c))).map(c => {
          const category = context.student.courseRecords.some(r => sid(r.courseId) === sid(c)) ? 'repeated' : 'new';
          return { courseId: sid(c), courseCode: c.courseCode, name: c.name, creditHours: c.creditHours, courseCategory: category,
            pricePerHourPiasters: category === 'repeated' ? 100000 : 80000 };
        }),
      };
    },

    async create(input, actor) {
      authorizeExtraHours(actor, 'create');
      const requestId = await transaction(async session => {
        const context = await loadContext(input.studentId, input.termId, session);
        if (sid(context.student.assignedAdvisorId) !== actor.id) fail(403, 'ASSIGNED_ADVISOR_REQUIRED', 'Only the assigned Advisor may request extra hours.');
        const prepared = prepare(context, input.requestedCourses);
        await lockStudent(context.student, session);
        const [request] = await Requests.create([{ ...prepared, studentId: input.studentId, academicTermId: input.termId, requestedByUserId: actor.id,
          requestStatus: 'SUBMITTED', coordinatorDecision: 'PENDING', settlementOption: null, settlementStatus: 'NOT_STARTED',
          statusHistory: [{ eventType: 'REQUEST_STATUS', value: 'SUBMITTED', changedByUserId: actor.id, changedAt: new Date(), note: 'Advisor submitted an extra-hours request.' }],
        }], { session });
        await notifyAction({ type: 'EXTRA_HOURS_SUBMITTED', message: 'An extra-hours request requires your review.',
          entityType: 'ExtraHoursRequest', entityId: request._id, eventKey: `extra-hours:${request._id}:submitted`, session });
        return sid(request);
      });
      return this.detail(requestId, actor);
    },

    async list(query, actor) {
      authorizeExtraHours(actor, 'list');
      const filter = {};
      if (actor.actor === 'advising_student') Object.assign(filter, { studentId: actor.studentId, coordinatorDecision: 'APPROVED' });
      if (actor.actor === 'advisor') filter.requestedByUserId = actor.id;
      if (query.studentNumber) {
        const student = await Students.findOne({ studentNumber: query.studentNumber }).select('_id').lean();
        if (!student || (actor.actor === 'advising_student' && sid(student) !== actor.studentId)) return { data: [], meta: { page: query.page, pageSize: query.pageSize, total: 0, totalPages: 0 } };
        filter.studentId = student._id;
      }
      if (query.advisorId) {
        if (actor.actor === 'advisor' && query.advisorId !== actor.id) fail(403, 'FORBIDDEN', 'Only your own requests may be listed.');
        filter.requestedByUserId = query.advisorId;
      }
      if (query.decision) {
        if (actor.actor === 'advising_student' && query.decision !== 'approved') fail(403, 'FORBIDDEN', 'Only approved requests are visible.');
        filter.coordinatorDecision = query.decision.toUpperCase();
      }
      if (query.settlementOption) filter.settlementOption = query.settlementOption === 'not_chosen' ? null : query.settlementOption.toUpperCase();
      if (query.settlementStatus) filter.settlementStatus = query.settlementStatus.toUpperCase();
      const total = await Requests.countDocuments(filter);
      const rows = await populated(Requests.find(filter)).sort({ submittedAt: -1, _id: -1 })
        .skip((query.page - 1) * query.pageSize).limit(query.pageSize).lean();
      return { data: rows.map(presentExtraHours), meta: { page: query.page, pageSize: query.pageSize, total, totalPages: Math.ceil(total / query.pageSize) } };
    },

    async options(actor) {
      authorizeExtraHours(actor, 'options');
      const ids = await Requests.distinct('requestedByUserId');
      const advisors = await Users.find({ _id: { $in: ids } }).select('_id fullName').sort({ fullName: 1, _id: 1 }).lean();
      return { advisors: advisors.map(user => ({ id: sid(user), name: user.fullName })) };
    },

    async detail(requestId, actor) {
      authorizeExtraHours(actor, 'detail');
      const request = await populated(Requests.findById(requestId)).lean();
      if (!request) fail(404, 'REQUEST_NOT_FOUND', 'Request not found.');
      authorizeExtraHours(actor, 'detail', request);
      return presentExtraHours(request);
    },

    async history(requestId, actor) {
      authorizeExtraHours(actor, 'history');
      const request = await Requests.findById(requestId).lean();
      if (!request) fail(404, 'REQUEST_NOT_FOUND', 'Request not found.');
      authorizeExtraHours(actor, 'history', request);
      // History is available for all of a student's own requests, independently
      // of the approved-only itemized/payment detail contract (requirement 88).
      return presentExtraHoursHistory(request);
    },

    async withdraw(requestId, input, actor) {
      authorizeExtraHours(actor, 'withdraw');
      await transaction(async session => {
        const request = await Requests.findById(requestId).session(session).lean();
        if (!request) fail(404, 'REQUEST_NOT_FOUND', 'Request not found.');
        authorizeExtraHours(actor, 'withdraw', request);
        if (request.requestStatus !== 'SUBMITTED' || request.coordinatorDecision !== 'PENDING'
            || request.settlementStatus !== 'NOT_STARTED' || request.paymentChoice != null
            || request.settlementOption != null || request.paymentReviewRequired === true) {
          fail(409, 'REQUEST_NOT_WITHDRAWABLE', 'Only an undecided, unsettled request can be withdrawn. Approved requests require the cancellation or refund flow.');
        }
        if (new Date(request.updatedAt).toISOString() !== input.expectedUpdatedAt) fail(409, 'REQUEST_CHANGED', 'The request changed. Reload before withdrawing.');
        const student = await Students.findById(request.studentId).session(session).lean();
        if (!student) fail(404, 'STUDENT_NOT_FOUND', 'Student not found.');
        await lockStudent(student, session);
        const at = new Date();
        const update = await Requests.updateOne({ _id: requestId, requestedByUserId: actor.id,
          requestStatus: 'SUBMITTED', coordinatorDecision: 'PENDING', settlementStatus: 'NOT_STARTED',
          paymentChoice: null, settlementOption: null, paymentReviewRequired: { $ne: true }, updatedAt: request.updatedAt },
        { $set: { requestStatus: 'WITHDRAWN', withdrawnByUserId: actor.id, withdrawnAt: at },
          $push: { statusHistory: { $each: [{ eventType: 'REQUEST_STATUS', value: 'WITHDRAWN',
            changedByUserId: actor.id, changedAt: at, note: 'Advisor withdrew the request before Coordinator decision.' }] } } },
        { session, runValidators: true });
        if (update.modifiedCount !== 1) fail(409, 'REQUEST_CHANGED', 'The request changed. Reload before withdrawing.');
      });
      return this.detail(requestId, actor);
    },

    async decide(requestId, input, actor) {
      authorizeExtraHours(actor, 'decision');
      await transaction(async session => {
        const request = await Requests.findById(requestId).session(session).lean();
        if (!request) fail(404, 'REQUEST_NOT_FOUND', 'Request not found.');
        if (request.requestStatus !== 'SUBMITTED' || request.coordinatorDecision !== 'PENDING' || request.settlementStatus !== 'NOT_STARTED') fail(409, 'REQUEST_ALREADY_DECIDED', 'This request is no longer awaiting a decision.');
        if (new Date(request.updatedAt).toISOString() !== input.expectedUpdatedAt) fail(409, 'REQUEST_CHANGED', 'The request changed. Reload before deciding.');
        const fields = { coordinatorDecision: input.decision.toUpperCase(), responseNote: input.responseNote, respondedByUserId: actor.id, respondedAt: new Date() };
        const student = await Students.findById(request.studentId).session(session).lean();
        if (!student) fail(404, 'STUDENT_NOT_FOUND', 'Student not found.');
        if (input.decision === 'approved') {
          const context = await loadContext(sid(request.studentId), sid(request.academicTermId), session);
        
const isBachelorProjectRequest =
  request.eligibilitySnapshot?.checks?.source ===
  "BACHELOR_PROJECT";

const prepared = isBachelorProjectRequest
  ? await prepareBachelorProjectApproval(
      context,
      request,
      session,
    )
  : prepare(
      context,
      request.requestedCourses.map((item) => ({
        courseId: sid(item.courseId),
        requestedHours: item.requestedHours,
      })),
      sid(request),
    );

          // Never silently approve a price different from the reviewed itemization.
          if (prepared.requestedCourses.some((item, index) => {
            const previous = request.requestedCourses[index];
            return item.courseCategory !== previous.courseCategory || item.costPerHour !== previous.costPerHour || item.calculatedCost !== previous.calculatedCost;
          }) || prepared.requestedHours !== request.requestedHours) fail(409, 'REQUEST_PRICE_CHANGED', 'The course classification or price changed. Reject this request and ask the Advisor to submit a new one.');
          Object.assign(fields, { eligibilitySnapshot: prepared.eligibilitySnapshot,
            approvedTotalCost: prepared.requestedCourses.reduce((sum, item) => sum + item.calculatedCost, 0), settlementStatus: 'AWAITING_PAYMENT_CHOICE' });
        }
        await lockStudent(student, session);
        const history = [{ eventType: 'COORDINATOR_DECISION', value: fields.coordinatorDecision, changedByUserId: actor.id, changedAt: fields.respondedAt, note: input.responseNote }];
        if (input.decision === 'approved') history.push({ eventType: 'SETTLEMENT_STATUS', value: 'AWAITING_PAYMENT_CHOICE', changedByUserId: actor.id, changedAt: fields.respondedAt, note: 'Approval recorded; hours remain inactive until settlement.' });
        const update = await Requests.updateOne({ _id: requestId, requestStatus: 'SUBMITTED', coordinatorDecision: 'PENDING', settlementStatus: 'NOT_STARTED', updatedAt: request.updatedAt },
          { $set: fields, $push: { statusHistory: { $each: history } } }, { session, runValidators: true });
        if (update.modifiedCount !== 1) fail(409, 'REQUEST_CHANGED', 'Another decision won. Reload the request.');
        await notifyStudent({ studentId: request.studentId, type: 'EXTRA_HOURS_DECIDED',
          message: `Your extra-hours request has been ${fields.coordinatorDecision.toLowerCase()}.`,
          entityType: 'ExtraHoursRequest', entityId: request._id, eventKey: `extra-hours:${request._id}:decided`, session });
      });
      return this.detail(requestId, actor);
    },
  };
}
