import mongoose from 'mongoose';
import { Schedule } from '../models/Schedule.js';
import { Student } from '../models/Student.js';
import { User } from '../models/User.js';
import { SlotChangeRequest } from '../models/SlotChangeRequest.js';
import { ExtraHoursRequest } from '../models/ExtraHoursRequest.js';
import { validateAdvisingDraft } from './advisingDraftValidationService.js';
import { recordScheduleActivity } from './schedule-activity-history/recordScheduleActivity.js';
import { assertAdvisingCanBeProcessed } from './advisingProcessingPolicy.js';

function fail(status, code, message) {
  throw Object.assign(new Error(message), { status, code });
}

// Factory keeps the production operation identical to the code exercised by unit tests.
export function createAdvisingProcessingService({
  startSession = () => mongoose.startSession(),
  schedules = Schedule,
  students = Student,
  users = User,
  slotRequests = SlotChangeRequest,
  extraRequests = ExtraHoursRequest,
  validate = validateAdvisingDraft,
  record = recordScheduleActivity,
} = {}) {
  return async function processAdvisingSchedule({ studentId, termId, actor, userId }) {
    if (!['advisor', 'coordinator'].includes(actor)) fail(403, 'FORBIDDEN', 'Advisor or Coordinator access required.');
    const session = await startSession();
    try {
      let result;
      await session.withTransaction(async () => {
        // Existing Req 79 validator authorizes the assigned Advisor and checks actual course/slot validity.
        const validation = await validate({ studentId, termId, actor, userId, session,
          allowedStates: ['READY_FOR_STUDENT_REVIEW'] });
        const schedule = await schedules.findOne({ _id: validation.scheduleId, studentId,
          academicTermId: termId, scheduleType: 'ADVISING' }).session(session).lean();
        if (!schedule || schedule.state !== 'READY_FOR_STUDENT_REVIEW') {
          fail(409, 'SCHEDULE_NOT_READY', 'Only a ready advising schedule can be processed.');
        }
        const pendingSlotChanges = await slotRequests.countDocuments({ studentId,
          scheduleId: schedule._id, status: 'PENDING' }).session(session);
        const extraHoursRequests = await extraRequests.find({ studentId, academicTermId: termId })
          .session(session).lean();
        assertAdvisingCanBeProcessed({ validation: { ...validation, state: schedule.state },
          pendingSlotChanges, extraHoursRequests });

        // Staff identity comes from database, NEVER from a client-supplied role/name.
        const staff = await users.findById(userId).select('_id fullName gucEmail role accountStatus advisorMembership')
          .session(session).lean();
        const allowed = actor === 'advisor' ? staff?.role === 'ADVISOR' && staff?.advisorMembership?.isActive === true
          : staff?.role === 'COORDINATOR';
        if (!allowed || staff.accountStatus !== 'ACTIVE') fail(403, 'FORBIDDEN', 'An active authorized staff account is required.');

        // Provisional version policy: a successful process creates the next version (0 -> 1).
        // Confirm with Req 123 owner before merging; history captures this committed version.
        const updated = await schedules.findOneAndUpdate({ _id: schedule._id, studentId,
          academicTermId: termId, scheduleType: 'ADVISING', state: 'READY_FOR_STUDENT_REVIEW',
          version: schedule.version, updatedAt: schedule.updatedAt },
        { $set: { state: 'PROCESSED' }, $inc: { version: 1 } }, { session, new: true });
        if (!updated) fail(409, 'SCHEDULE_CHANGED', 'The schedule changed. Refresh and retry processing.');
        const studentUpdate = await students.updateOne({ _id: studentId, studentType: 'ADVISING' },
          { $set: { workflowStatus: 'processed', blockingStep: null, workflowLastUpdatedAt: new Date() } },
          { session });
        if (studentUpdate.matchedCount !== 1) fail(409, 'STUDENT_CHANGED', 'The advising student is no longer available.');
        await record({ studentId, schedule: updated, action: 'PROCESSED', staff, session });
        result = { studentId: String(studentId), termId: String(termId), scheduleId: String(updated._id),
          state: updated.state, version: updated.version, workflowStatus: 'processed', blockingStep: null };
      });
      return result;
    } finally {
      await session.endSession();
    }
  };
}

export const processAdvisingSchedule = createAdvisingProcessingService();
