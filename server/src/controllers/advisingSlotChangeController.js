import { changeAdvisingDraftSlotGroup } from '../services/advisingSlotChangeService.js';
export async function changeAdvisingDraftSlotGroupController(req, res, next) {
  try {
    const data = await changeAdvisingDraftSlotGroup({ ...req.validated.params, ...req.validated.query, ...req.validated.body,
      actor: req.user.actor, userId: req.user.id });
    return res.json({ data });
  } catch (error) {
    if (Number.isInteger(error.status)) return res.status(error.status).json({ error: { code: error.code, message: error.message } });
    return next(error);
  }
}
