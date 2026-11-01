import { addEligibleCourseToDraft } from '../services/advisingCourseSelectionService.js';

export async function addEligibleCourseController(req, res, next) {
  try {
    const data = await addEligibleCourseToDraft({
      ...req.validated.params,
      ...req.validated.body,
      actor: req.user.actor,
      userId: req.user.id,
    });
    return res.status(201).json({ data });
  } catch (error) {
    if (Number.isInteger(error.status)) {
      return res.status(error.status).json({ error: { code: error.code, message: error.message } });
    }
    return next(error);
  }
}
