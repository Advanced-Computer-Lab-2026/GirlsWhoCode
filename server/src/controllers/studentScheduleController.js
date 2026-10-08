import {
  getRegisteredCourses,
  getRegisteredCourseDetails,
} from "../services/studentScheduleService.js";

export async function getRegisteredCoursesController(
  req,
  res,
  next,
) {
  try {
    const result = await getRegisteredCourses(
      req.validated.params.studentId,
      req.validated.query.termId,
    );

    return res.status(200).json({
      data: result,
    });
  } catch (error) {
    if (
      error.code === "STUDENT_NOT_FOUND" ||
      error.code === "SCHEDULE_NOT_FOUND" ||
      error.code === "COURSE_OFFERING_NOT_FOUND" ||
      error.code === "COURSE_NOT_FOUND"
    ) {
      return res.status(404).json({
        error: {
          code: error.code,
          message: error.message,
        },
      });
    }

    if (error.code === "SCHEDULE_NOT_VISIBLE") {
      return res.status(403).json({
        error: {
          code: error.code,
          message: error.message,
        },
      });
    }

    next(error);
  }
}

export async function getRegisteredCourseDetailsController(
  req,
  res,
  next,
) {
  try {
    const result = await getRegisteredCourseDetails(
      req.validated.params.studentId,
      req.validated.query.termId,
      req.validated.params.courseOfferingId,
    );

    return res.status(200).json({
      data: result,
    });
  } catch (error) {
    if (
      error.code === "STUDENT_NOT_FOUND" ||
      error.code === "SCHEDULE_NOT_FOUND" ||
      error.code === "REGISTERED_COURSE_NOT_FOUND" ||
      error.code === "COURSE_OFFERING_NOT_FOUND" ||
      error.code === "COURSE_NOT_FOUND"
    ) {
      return res.status(404).json({
        error: {
          code: error.code,
          message: error.message,
        },
      });
    }

    if (error.code === "SCHEDULE_NOT_VISIBLE") {
      return res.status(403).json({
        error: {
          code: error.code,
          message: error.message,
        },
      });
    }

    next(error);
  }
}