import { AcademicTerm } from '../models/AcademicTerm.js';
import { Student } from '../models/Student.js';
import { SwapRequest } from '../models/SwapRequest.js';
import { isWholeScheduleSwapDeadlineOpen } from './studentFeaturePolicy.js';

const workflowByStatus = {
  OPEN: 'swap_request_open',
  COMPLETED: 'swap_completed',
  WITHDRAWN: 'swap_withdrawn',
  EXPIRED: 'swap_expired',
};

export async function setSwapWorkflow(studentId, status, at, session) {
  await Student.updateOne(
    { _id: studentId, studentType: 'NORMAL' },
    {
      $set: {
        workflowStatus: workflowByStatus[status],
        blockingStep: status === 'OPEN' ? 'SWAP_MATCH_REQUIRED' : null,
        workflowLastUpdatedAt: at,
      },
    },
    { session, runValidators: true },
  );
}

export async function closeOpenSwapRequest(request, status, at, session) {
  const fields = status === 'WITHDRAWN' ? { status, withdrawnAt: at } : { status };
  const result = await SwapRequest.updateOne(
    { _id: request._id, requesterStudentId: request.requesterStudentId, status: 'OPEN' },
    { $set: fields },
    { session },
  );
  if (result.modifiedCount !== 1) return false;

  await setSwapWorkflow(request.requesterStudentId, status, at, session);
  return true;
}

export async function expireOpenSwapRequest(requestId) {
  return SwapRequest.db.transaction(async (session) => {
    const request = await SwapRequest.findOne({ _id: requestId, status: 'OPEN' })
      .select('_id requesterStudentId academicTermId').session(session).lean();
    if (!request) return false;

    const term = await AcademicTerm.findById(request.academicTermId)
      .select('wholeScheduleSwapDeadline').session(session).lean();
    const now = new Date();
    if (isWholeScheduleSwapDeadlineOpen(now, term?.wholeScheduleSwapDeadline)) return false;

    return closeOpenSwapRequest(request, 'EXPIRED', now, session);
  });
}

export async function expireOpenSwapRequests(scope = {}) {
  const requests = await SwapRequest.find({ ...scope, status: 'OPEN' })
    .select('_id academicTermId').lean();
  if (!requests.length) return;

  const terms = await AcademicTerm.find({
    _id: { $in: requests.map((request) => request.academicTermId) },
  }).select('_id wholeScheduleSwapDeadline').lean();
  const deadlineByTerm = new Map(terms.map((term) => [String(term._id), term.wholeScheduleSwapDeadline]));
  const now = new Date();

  for (const request of requests) {
    if (!isWholeScheduleSwapDeadlineOpen(now, deadlineByTerm.get(String(request.academicTermId)))) {
      await expireOpenSwapRequest(request._id);
    }
  }
}

export function startSwapRequestExpiry() {
  let running = false;

  async function check() {
    if (running) return;
    running = true;

    try {
      await expireOpenSwapRequests();
    } catch (error) {
      console.error('Swap request expiry check failed:', error.message);
    } finally {
      running = false;
    }
  }

  const timer = setInterval(check, 60_000);
  timer.unref();
  void check();
  return () => clearInterval(timer);
}