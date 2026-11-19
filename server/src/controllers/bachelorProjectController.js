
import {
  getBachelorProjectOptions,
  assignBachelorProject,
} from "../services/bachelorProjectService.js";

import {
  priceRequestedCourses,
} from "../services/extraHoursPolicy.js";

function handleError(error, res, next) {
  if (error.status) {
    return res.status(error.status).json({
      error: {
        code: error.code,
        message: error.message,
      },
    });
  }

  return next(error);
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

    return res.status(200).json({ data });
  } catch (error) {
    return handleError(error, res, next);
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

      getCostPerHour: async ({ student, course }) => {
        const [pricedCourse] = priceRequestedCourses(
          student,
          [course],
          [
            {
              courseId: course._id,
              requestedHours: course.creditHours,
            },
          ],
        );

        return pricedCourse.costPerHour;
      },
    });

    return res.status(200).json({
      message: data.extraHoursRequestId
        ? "Bachelor Project assigned and Extra Hours Request submitted."
        : "Bachelor Project added to the schedule.",
      data,
    });
  } catch (error) {
    return handleError(error, res, next);
  }
}
