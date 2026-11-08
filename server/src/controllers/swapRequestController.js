import {
  completeSwapRequest,
  listEligibleSwapRequests,
  listMySwapRequests,
  submitSwapRequest,
  withdrawSwapRequest,
} from "../services/swapRequestService.js";

export async function createSwapRequestController(
  req,
  res,
  next,
) {
  try {
    const result = await submitSwapRequest({
      actor: req.user.actor,
      currentStudentId: req.user.studentId,
      termId: req.validated.body.termId,
      desiredTemplateIds:
        req.validated.body.desiredTemplateIds,
    });

    return res.status(201).json({
      data: result,
    });
  } catch (error) {
    return next(error);
  }
}

export async function listEligibleSwapRequestsController(
  req,
  res,
  next,
) {
  try {
    const result = await listEligibleSwapRequests({
      actor: req.user.actor,
      currentStudentId: req.user.studentId,
      termId: req.validated.query.termId,
    });

    return res.status(200).json({
      data: result,
    });
  } catch (error) {
    return next(error);
  }
}

export async function completeSwapRequestController(
  req,
  res,
  next,
) {
  try {
    const result = await completeSwapRequest({
      actor: req.user.actor,
      currentStudentId: req.user.studentId,
      requestId: req.validated.params.requestId,
    });

    return res.status(200).json({
      data: result,
    });
  } catch (error) {
    return next(error);
  }
}

export async function listMySwapRequestsController(
  req,
  res,
  next,
) {
  try {
    const result = await listMySwapRequests({
      actor: req.user.actor,
      currentStudentId: req.user.studentId,
      termId: req.validated.query.termId,
    });

    return res.status(200).json({
      data: result,
    });
  } catch (error) {
    return next(error);
  }
}

export async function withdrawSwapRequestController(req, res, next) {
  try {
    const data = await withdrawSwapRequest({
      currentStudentId: req.user.studentId,
      requestId: req.validated.params.requestId,
    });
    return res.json({ data });
  } catch (error) {
    return next(error);
  }
}
