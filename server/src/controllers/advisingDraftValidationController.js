import { validateAdvisingDraft } from '../services/advisingDraftValidationService.js';
export async function validateAdvisingDraftController(req, res, next) {
  try {
    const data = await validateAdvisingDraft({ studentId: req.validated.params.studentId,
      termId: req.validated.query.termId, actor: req.user.actor, userId: req.user.id });
    res.status(200).json({ data });
  } catch (error) {
    if (error.status) return res.status(error.status).json({ error: { code: error.code, message: error.message } });
    next(error);
  }
}
