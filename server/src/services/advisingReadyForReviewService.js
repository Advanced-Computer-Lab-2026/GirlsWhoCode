import mongoose from 'mongoose';
import { Schedule } from '../models/Schedule.js';
import { Student } from '../models/Student.js';
import { validateAdvisingDraft } from './advisingDraftValidationService.js';
import { assertDraftCanBeMarkedReady } from './advisingReadyForReviewPolicy.js';

function fail(status, code, message, details) {
  throw Object.assign(new Error(message), { status, code, ...(details ? { details } : {}) });
}

// Requirement 80: validation and transition share one transaction so an edited
// draft cannot be marked ready using a stale validation result.
export async function markAdvisingScheduleReady({ studentId, termId, actor, userId }) {
  const session = await mongoose.startSession();
  try {
    let result;
    await session.withTransaction(async () => {
      const validation = await validateAdvisingDraft({ studentId, termId, actor, userId, session });
      assertDraftCanBeMarkedReady(validation);

      const updated = await Schedule.findOneAndUpdate(
        { _id: validation.scheduleId, studentId, academicTermId: termId,
          scheduleType: 'ADVISING', state: 'DRAFT', updatedAt: validation.updatedAt },
        { $set: { state: 'READY_FOR_STUDENT_REVIEW' } },
        { new: true, session },
      );
      if (!updated) fail(409, 'DRAFT_CHANGED', 'The draft changed while it was being validated. Refresh and try again.');

      const studentUpdate = await Student.updateOne(
        { _id: studentId, studentType: 'ADVISING' },
        { $set: { workflowStatus: 'ready_for_student_review',
          blockingStep: 'STUDENT_REVIEW_REQUIRED', workflowLastUpdatedAt: new Date() } },
        { session },
      );
      if (studentUpdate.matchedCount !== 1) fail(409, 'STUDENT_CHANGED', 'The advising student is no longer available.');

      result = { studentId, termId, scheduleId: String(updated._id),
        state: updated.state, version: updated.version,
        workflowStatus: 'ready_for_student_review', blockingStep: 'STUDENT_REVIEW_REQUIRED' };
    });
    return result;
  } finally {
    await session.endSession();
  }
}
