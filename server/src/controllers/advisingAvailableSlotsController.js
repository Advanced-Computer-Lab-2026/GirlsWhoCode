import { getAdvisingAvailableSlots } from '../services/advisingAvailableSlotsService.js';

export async function getAdvisingAvailableSlotsController(req, res, next) {
  try {
    const data = await getAdvisingAvailableSlots({
      studentId: req.validated.params.studentId,
      offeringId: req.validated.params.offeringId,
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
