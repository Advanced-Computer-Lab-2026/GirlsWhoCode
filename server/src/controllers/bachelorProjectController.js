import {
  getBachelorProjectOptions,
  assignBachelorProject,
} from "../services/bachelorProjectService.js";

function handleError(error, res, next) {
  if (error.status) {
    return res.status(error.status).json({
      error: {
        code: error.code,
        message: error.message,
      },
    });
  }

  next(error);
}

export async function getBachelorProjectOptionsController(
  req,
  res,
  next,
) {
  try {
    const data = await getBachelorProjectOptions({
      studentId: req.validated.params.studentId,
      termId: req.validated.query.termId,
    });

    res.status(200).json({ data });
  } catch (error) {
    handleError(error, res, next);
  }
}

export async function assignBachelorProjectController(
  req,
  res,
  next,
) {
  try {
    const data = await assignBachelorProject({
      requestedByUserId: req.user._id,
      studentId: req.validated.params.studentId,
      ...req.validated.body,
    });

    res.status(200).json({
      message: "Bachelor project added to the schedule.",
      data,
    });
  } catch (error) {
    handleError(error, res, next);
  }
}