import mongoose from 'mongoose';
import { Schedule } from '../models/Schedule.js';
import { Student } from '../models/Student.js';
import { User } from '../models/User.js';
import { recordScheduleActivity } from './schedule-activity-history/recordScheduleActivity.js';
import { assertScheduleCanBeReopened, validateReopeningReason } from './advisingReopeningPolicy.js';

function fail(status, code, message) {
  throw Object.assign(new Error(message), { status, code });
}

// Requirement 82: use one transaction for the schedule, Student workflow, and history.
// Factory dependency injection lets tests execute the EXACT function used in production.
export function createAdvisingReopeningService({
  startSession = () => mongoose.startSession(),
  schedules = Schedule,
  students = Student,
  users = User,
  record = recordScheduleActivity,
} = {}) {
  return async function reopenAdvisingSchedule({ studentId, termId, actor, userId, reopeningReason }) {
    if (!['advisor', 'coordinator'].includes(actor)) fail(403, 'FORBIDDEN', 'Advisor or Coordinator access required.');
    const reason = validateReopeningReason(reopeningReason);
    const session = await startSession();
    try {
      let result;
      await session.withTransaction(async () => {
        // Deliberately sequential: concurrent operations on one MongoDB session are unsupported.
        const student = await students.findById(studentId).session(session).lean();
        if (!student || student.studentType !== 'ADVISING') {
          fail(404, 'STUDENT_NOT_FOUND', 'Advising student not found.');
        }
        if (actor === 'advisor' && String(student.assignedAdvisorId) !== String(userId)) {
          fail(403, 'ASSIGNED_ADVISOR_REQUIRED', 'Only the assigned Advisor may reopen this schedule.');
        }
        const schedule = await schedules.findOne({ studentId, academicTermId: termId,
          scheduleType: 'ADVISING' }).session(session).lean();
        assertScheduleCanBeReopened(schedule, student, actor, userId);

        const staff = await users.findById(userId)
          .select('_id fullName gucEmail role accountStatus advisorMembership')
          .session(session).lean();
        const staffAllowed = actor === 'advisor'
          ? staff?.role === 'ADVISOR' && staff?.advisorMembership?.isActive === true
          : staff?.role === 'COORDINATOR';
        if (!staffAllowed || staff.accountStatus !== 'ACTIVE') {
          fail(403, 'FORBIDDEN', 'An active authorized staff account is required.');
        }

        // Provisional agreement: each successful state transition creates a new version.
        // Confirm increment semantics with the Req 123 owner before merging.
        const updated = await schedules.findOneAndUpdate({ _id: schedule._id, studentId,
          academicTermId: termId, scheduleType: 'ADVISING', state: 'PROCESSED',
          version: schedule.version, updatedAt: schedule.updatedAt },
        { $set: { state: 'DRAFT' }, $inc: { version: 1 } }, { session, new: true });
        if (!updated) fail(409, 'SCHEDULE_CHANGED', 'The schedule changed. Refresh and try again.');

        const studentUpdate = await students.updateOne({ _id: studentId, studentType: 'ADVISING' },
          { $set: { workflowStatus: 'reopened', blockingStep: 'ADVISOR_REVIEW_REQUIRED',
            workflowLastUpdatedAt: new Date() } }, { session });
        if (studentUpdate.matchedCount !== 1) {
          fail(409, 'STUDENT_CHANGED', 'The advising student is no longer available.');
        }
        await record({ studentId, schedule: updated, action: 'REOPENED',
          reopeningReason: reason, staff, session });
        result = { studentId: String(studentId), termId: String(termId),
          scheduleId: String(updated._id), state: updated.state, version: updated.version,
          workflowStatus: 'reopened', blockingStep: 'ADVISOR_REVIEW_REQUIRED' };
      });
      return result;
    } finally {
      await session.endSession();
    }
  };
}

export const reopenAdvisingSchedule = createAdvisingReopeningService();
