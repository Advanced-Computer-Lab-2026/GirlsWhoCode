import { getAdvisingEligibleCourses } from '../services/advisingEligibleCoursesService.js';

export async function getAdvisingEligibleCoursesController(req, res, next) {
  try {
    const data = await getAdvisingEligibleCourses({
      studentId: req.validated.params.studentId,
      termId: req.validated.query.termId,
    });
    return res.status(200).json({ data });
  } catch (error) {
    if (error.status) return res.status(error.status).json({ error: { code: error.code, message: error.message } });
    next(error);
  }
}
