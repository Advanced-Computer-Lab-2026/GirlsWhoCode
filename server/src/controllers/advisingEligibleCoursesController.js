import { getAdvisingEligibleCourses } from '../services/advisingEligibleCoursesService.js';

async function readEligibleCourses(req, res, next, requireDraft) {
  try {
    const data = await getAdvisingEligibleCourses({
      studentId: req.validated.params.studentId,
      termId: req.validated.query.termId,
      requireDraft,
    });
    return res.status(200).json({ data });
  } catch (error) {
    if (error.status) return res.status(error.status).json({ error: { code: error.code, message: error.message } });
    next(error);
  }
}

export function getAdvisingEligibleCoursesController(req, res, next) {
  return readEligibleCourses(req, res, next, true);
}

export function getAdvisingEligibleCoursesPreviewController(req, res, next) {
  return readEligibleCourses(req, res, next, false);
}
