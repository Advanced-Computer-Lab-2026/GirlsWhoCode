import { notifyAssignedAdvisor } from './workflowNotificationService.js';
import { AcademicTerm } from '../models/AcademicTerm.js';
import { CourseOffering } from '../models/CourseOffering.js';
import { Schedule } from '../models/Schedule.js';
import { SlotChangeRequest } from '../models/SlotChangeRequest.js';
import { isAdvisingDeadlineOpen } from './studentFeaturePolicy.js';
import { syncSlotChangeWorkflow } from './syncSlotChangeWorkflow.js';

function fail(status, code, message) {
  throw Object.assign(new Error(message), { status, code });
}

export async function submitSlotChangeRequest(studentId, input, { beforeMutation, session: outerSession } = {}) {
  const run = async (session) => {
    const { termId, courseOfferingId, currentSlotId, preferenceNote } = input;
    const term = await AcademicTerm.findById(termId).select('advisingDeadline').session(session).lean();
    if (!term) fail(404, 'TERM_NOT_FOUND', 'No academic term was found.');
    if (!term.advisingDeadline || !isAdvisingDeadlineOpen(new Date(), term.advisingDeadline)) {
      fail(409, 'ADVISING_CLOSED', 'The advising deadline has passed or is unavailable.');
    }

    // Lock the schedule against concurrent processing or reopening.
    const schedule = await Schedule.findOneAndUpdate(
      {
        studentId,
        academicTermId: termId,
        scheduleType: 'ADVISING',
        state: 'READY_FOR_STUDENT_REVIEW',
        courseAssignments: { $elemMatch: { courseOfferingId, assignedSlotIds: currentSlotId } },
      },
      { $currentDate: { updatedAt: true } },
      { session, timestamps: false },
    ).select('_id').lean();
    if (!schedule) {
      fail(409, 'SLOT_NOT_AVAILABLE', 'Select an assigned slot from your schedule while it is ready for student review.');
    }

    const offering = await CourseOffering.findOne({ _id: courseOfferingId, academicTermId: termId })
      .select('slots').session(session).lean();
    const slot = offering?.slots.find((candidate) => String(candidate._id) === currentSlotId.toLowerCase());
    if (!slot) fail(409, 'SLOT_NOT_AVAILABLE', 'The assigned slot is unavailable in this term.');

    if (beforeMutation) await beforeMutation(session);

    const [request] = await SlotChangeRequest.create([{
      studentId,
      scheduleId: schedule._id,
      courseOfferingId,
      currentSlotId,
      componentType: slot.type,
      preferenceNote: preferenceNote || null,
    }], { session });

    await syncSlotChangeWorkflow(studentId, session);
    await notifyAssignedAdvisor({ studentId, requestId: request._id, action: 'SUBMITTED', session });
    return { id: String(request._id), status: request.status };
  };
  return outerSession ? run(outerSession) : Schedule.db.transaction(run);
}

function slotDetails(offering, slotId) {
  if (!slotId) return null;
  const slot = offering?.slots.find((candidate) => String(candidate._id) === String(slotId));
  return {
    id: String(slotId),
    groupNumber: slot?.groupNumber ?? null,
    day: slot?.day ?? null,
    startTime: slot?.startTime ?? null,
    endTime: slot?.endTime ?? null,
  };
}

export async function listSlotChangeRequests(studentId, termId) {
  const schedule = await Schedule.findOne({ studentId, academicTermId: termId, scheduleType: 'ADVISING' })
    .select('_id').lean();
  if (!schedule) return [];

  const requests = await SlotChangeRequest.find({ studentId, scheduleId: schedule._id })
    .sort({ submittedAt: -1, _id: -1 })
    .populate({ path: 'courseOfferingId', select: 'slots courseId', populate: { path: 'courseId', select: 'courseCode name' } })
    .populate('respondedByUserId', 'fullName')
    .lean();

  return requests.map((request) => ({
    id: String(request._id),
    courseCode: request.courseOfferingId?.courseId?.courseCode ?? null,
    courseName: request.courseOfferingId?.courseId?.name ?? null,
    componentType: request.componentType,
    currentSlot: slotDetails(request.courseOfferingId, request.currentSlotId),
    replacementSlot: slotDetails(request.courseOfferingId, request.replacementSlotId),
    preferenceNote: request.preferenceNote,
    status: request.status,
    responseNote: request.responseNote,
    responderName: request.respondedByUserId?.fullName ?? null,
    respondedAt: request.respondedAt,
    submittedAt: request.submittedAt,
    withdrawnAt: request.withdrawnAt,
  }));
}

export async function withdrawSlotChangeRequest(studentId, requestId, { beforeMutation, session: outerSession } = {}) {
  const run = async (session) => {
    const ownedRequest = { _id: requestId, studentId };
    if (beforeMutation) {
      const request = await SlotChangeRequest.findOne({ ...ownedRequest, status: 'PENDING' })
        .select('scheduleId').session(session).lean();
      if (!request) fail(409, 'REQUEST_NOT_PENDING', 'No owned pending request was found.');
      const schedule = await Schedule.findOneAndUpdate(
        { _id: request.scheduleId, studentId, scheduleType: 'ADVISING', state: 'READY_FOR_STUDENT_REVIEW' },
        { $currentDate: { updatedAt: true } }, { session, timestamps: false },
      ).select('_id').lean();
      if (!schedule) fail(409, 'SLOT_NOT_AVAILABLE', 'The schedule is not ready for student review.');
      await beforeMutation(session);
    }
    const result = await SlotChangeRequest.updateOne(
      { ...ownedRequest, status: 'PENDING' },
      { $set: { status: 'WITHDRAWN', withdrawnAt: new Date() } },
      { session, runValidators: true },
    );
    if (!result.modifiedCount) {
      if (!await SlotChangeRequest.exists(ownedRequest).session(session)) {
        fail(404, 'REQUEST_NOT_FOUND', 'No slot-change request was found.');
      }
      fail(409, 'REQUEST_NOT_PENDING', 'Only pending slot-change requests can be withdrawn.');
    }
    await syncSlotChangeWorkflow(studentId, session);
    await notifyAssignedAdvisor({ studentId, requestId, action: 'WITHDRAWN', session });
    return { id: requestId, status: 'WITHDRAWN' };
  };
  return outerSession ? run(outerSession) : Schedule.db.transaction(run);
}
