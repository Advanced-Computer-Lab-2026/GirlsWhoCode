import { Schedule } from '../models/Schedule.js';
import { SlotChangeRequest } from '../models/SlotChangeRequest.js';
import { Student } from '../models/Student.js';

export async function syncSlotChangeWorkflow(studentId, session) {
  const student = await Student.findOne({ _id: studentId, studentType: 'ADVISING' })
    .select('workflowStatus workflowLastUpdatedAt')
    .session(session)
    .lean();

  if (!['ready_for_student_review', 'change_request_pending'].includes(student?.workflowStatus)) {
    return;
  }

  // Student workflow fields are shared across terms.
  const schedules = await Schedule.find({
    studentId,
    scheduleType: 'ADVISING',
    state: 'READY_FOR_STUDENT_REVIEW',
  }).select('_id').session(session).lean();
  if (!schedules.length) return;

  const pending = await SlotChangeRequest.exists({
    studentId,
    scheduleId: { $in: schedules.map((schedule) => schedule._id) },
    status: 'PENDING',
  }).session(session);

  // Advance the timestamp even when the label stays the same so concurrent
  // request changes for this student conflict and the transaction can retry.
  const previousTime = student.workflowLastUpdatedAt?.getTime() ?? 0;
  await Student.updateOne(
    { _id: studentId, studentType: 'ADVISING' },
    {
      $set: {
        workflowStatus: pending ? 'change_request_pending' : 'ready_for_student_review',
        blockingStep: pending ? 'ADVISOR_CHANGE_REVIEW_REQUIRED' : 'STUDENT_REVIEW_REQUIRED',
        workflowLastUpdatedAt: new Date(Math.max(Date.now(), previousTime + 1)),
      },
    },
    { session, runValidators: true },
  );
}