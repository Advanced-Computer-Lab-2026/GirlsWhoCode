import {
  updateCourseOfferingPublication,
  listCourseOfferingsByTerm,
} from "../services/courseOfferingService.js";

export async function updateCourseOfferingPublicationController(
  req,
  res,
  next,
) {
  try {
    const courseOffering = await updateCourseOfferingPublication(
      req.validated.params.offeringId,
      req.validated.body.isPublished,
    );

    if (!courseOffering) {
      return res.status(404).json({
        error: {
          code: "COURSE_OFFERING_NOT_FOUND",
          message: "Course offering not found.",
        },
      });
    }

    return res.status(200).json({
      data: courseOffering,
    });
  } catch (error) {
    if (error.status === 409) return res.status(409).json({ error: { code: error.code, message: error.message,
      ...(error.details ? { details: error.details } : {}) } });
    if (error.code === "COURSE_OFFERING_IN_USE") {
      return res.status(409).json({
        error: {
          code: "COURSE_OFFERING_IN_USE",
          message: error.message,
        },
      });
    }

    next(error);
  }
}
export async function listCourseOfferingsController(
  req,
  res,
  next,
) {
  try {
    const { termId, page, pageSize } = req.validated.query;

    const result = await listCourseOfferingsByTerm(
      termId,
      page,
      pageSize,
    );

    return res.status(200).json({
      data: result.offerings,
      meta: result.meta,
    });
  } catch (error) {
    next(error);
  }
}
