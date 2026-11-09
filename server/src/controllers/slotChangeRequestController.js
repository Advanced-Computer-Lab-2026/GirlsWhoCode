import {
  listSlotChangeRequests,
  submitSlotChangeRequest,
  withdrawSlotChangeRequest,
} from '../services/slotChangeRequestService.js';

export async function listSlotChangeRequestsController(req, res) {
  const data = await listSlotChangeRequests(req.user.studentId, req.validated.query.termId);
  res.json({ data });
}

export async function submitSlotChangeRequestController(req, res) {
  const data = await submitSlotChangeRequest(req.user.studentId, req.validated.body);
  res.status(201).json({ data });
}

export async function withdrawSlotChangeRequestController(req, res) {
  const data = await withdrawSlotChangeRequest(req.user.studentId, req.validated.params.requestId);
  res.json({ data });
}
