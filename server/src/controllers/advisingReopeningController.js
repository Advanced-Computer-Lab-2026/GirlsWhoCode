import { reopenAdvisingSchedule } from '../services/advisingReopeningService.js';

export async function reopenAdvisingScheduleController(req, res, next) {
  try {
    const data = await reopenAdvisingSchedule({
      studentId: req.validated.params.studentId,
      termId: req.validated.body.termId,
      reopeningReason: req.validated.body.reason,
      actor: req.user.actor,
      userId: req.user.id,
    });
    return res.status(200).json({ data });
  } catch (error) {
    if (Number.isInteger(error.status)) {
      return res.status(error.status).json({
        error: { code: error.code, message: error.message,
          ...(error.details ? { details: error.details } : {}) },
      });
    }
    return next(error);
  }
}
