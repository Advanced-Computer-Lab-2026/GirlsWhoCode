import {
  listStaffSlotChangeRequests,
} from '../services/staffSlotChangeRequestService.js';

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