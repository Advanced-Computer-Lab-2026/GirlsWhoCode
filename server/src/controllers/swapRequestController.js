import { submitSwapRequest } from "../services/swapRequestService.js";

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