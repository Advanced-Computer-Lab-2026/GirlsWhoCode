import { getAdvisingCreditHours } from '../services/advisingCreditHoursService.js';

export async function getAdvisingCreditHoursController(req, res, next) {
  try {
    const data = await getAdvisingCreditHours({
      studentId: req.validated.params.studentId,
      termId: req.validated.query.termId,
    });
    return res.status(200).json({ data });
  } catch (error) {
    if (error.status) {
      return res.status(error.status).json({ error: { code: error.code, message: error.message } });
    }
    return next(error);
  }
}
