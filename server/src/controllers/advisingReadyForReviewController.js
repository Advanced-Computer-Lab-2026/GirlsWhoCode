import { markAdvisingScheduleReady } from '../services/advisingReadyForReviewService.js';

export async function markAdvisingScheduleReadyController(req, res, next) {
  try {
    const data = await markAdvisingScheduleReady({
      studentId: req.validated.params.studentId,
      termId: req.validated.body.termId,
      actor: req.user.actor,
      userId: req.user.id,
    });
    return res.status(200).json({ data });
  } catch (error) {
    if (Number.isInteger(error.status)) return res.status(error.status).json({
      error: { code: error.code, message: error.message, ...(error.details ? { details: error.details } : {}) },
    });
    return next(error);
  }
}
