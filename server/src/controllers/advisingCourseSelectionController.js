import { removeNonMandatoryCourseFromDraft } from '../services/advisingCourseRemovalService.js';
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

export async function removeNonMandatoryCourseController(req, res, next) {
  try {
    const data = await removeNonMandatoryCourseFromDraft({
      ...req.validated.params,
      ...req.validated.body,
      actor: req.user.actor,
      userId: req.user.id,
    });
    return res.status(200).json({ data });
  } catch (error) {
    if (Number.isInteger(error.status)) {
      return res.status(error.status).json({ error: { code: error.code, message: error.message } });
    }
    return next(error);
  }
}
