import { selectMandatoryCourse } from "../services/advisingMandatoryCourseSelectionService.js";

export async function selectMandatoryCourseController(req, res, next) {
  try {
    const data = await selectMandatoryCourse({
      studentId: req.validated.params.studentId,
      termId: req.validated.body.termId,
      offeringId: req.validated.body.offeringId,
      actor: req.user.actor,
      userId: req.user.id,
    });

    return res.status(201).json({ data });
  } catch (error) {
    if (Number.isInteger(error.status)) {
      return res.status(error.status).json({
        error: {
          code: error.code,
          message: error.message,
        },
      });
    }

    next(error);
  }
}