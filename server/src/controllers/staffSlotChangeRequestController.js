import {
  listStaffSlotChangeRequests,
  getStaffSlotChangeRequest,
  getStaffSlotChangeComparison,
} from '../services/staffSlotChangeRequestService.js';
import {
  decideStaffSlotChangeRequest,
} from '../services/staffSlotChangeDecisionService.js';

export async function listStaffSlotChangeRequestsController(
  req,
  res,
) {
  const result = await listStaffSlotChangeRequests({
    actor: req.user.actor,
    staffUserId: req.user.id,
    ...req.validated.query,
  });

  res.status(200).json(result);
}
export async function getStaffSlotChangeRequestController(req, res) {
  const data = await getStaffSlotChangeRequest({
    actor: req.user.actor,
    staffUserId: req.user.id,
    requestId: req.validated.params.requestId,
  });

  res.status(200).json({ data });
}
export async function getStaffSlotChangeComparisonController(
  req,
  res,
) {
  const data = await getStaffSlotChangeComparison({
    actor: req.user.actor,
    staffUserId: req.user.id,
    requestId: req.validated.params.requestId,
  });

  res.status(200).json({ data });
}
export async function decideStaffSlotChangeRequestController(
  req,
  res,
) {
  const data = await decideStaffSlotChangeRequest({
    actor: req.user.actor,
    staffUserId: req.user.id,
    requestId: req.validated.params.requestId,
    input: req.validated.body,
  });

  res.status(200).json({ data });
}