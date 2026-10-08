import {
  createStandardScheduleTemplate,
  updateStandardScheduleTemplate,
  listStandardScheduleTemplatesByTerm,
  updateStandardScheduleTemplatePublication,
} from "../services/standardScheduleTemplateService.js";

export async function createStandardScheduleTemplateController(
  req,
  res,
  next,
) {
  try {
    const template = await createStandardScheduleTemplate(
      req.validated.body,
    );

    return res.status(201).json({
      data: template,
    });
  } catch (error) {
    if (
      error.code === "ACADEMIC_TERM_NOT_FOUND" ||
      error.code === "COURSE_OFFERING_NOT_FOUND"
    ) {
      return res.status(404).json({
        error: {
          code: error.code,
          message: error.message,
        },
      });
    }

    if (
      error.code === "COURSE_OFFERING_TERM_MISMATCH" ||
      error.code === "INVALID_ASSIGNED_SLOT" ||
      error.code === "STANDARD_TEMPLATE_ALREADY_EXISTS"
    ) {
      return res.status(409).json({
        error: {
          code: error.code,
          message: error.message,
        },
      });
    }

    next(error);
  }
}

export async function updateStandardScheduleTemplateController(
  req,
  res,
  next,
) {
  try {
    const template = await updateStandardScheduleTemplate(
      req.validated.params.templateId,
      req.validated.body,
    );

    return res.status(200).json({
      data: template,
    });
  } catch (error) {
    if (
      error.code === "STANDARD_TEMPLATE_NOT_FOUND" ||
      error.code === "COURSE_OFFERING_NOT_FOUND"
    ) {
      return res.status(404).json({
        error: {
          code: error.code,
          message: error.message,
        },
      });
    }

    if (
      error.code === "COURSE_OFFERING_TERM_MISMATCH" ||
      error.code === "INVALID_ASSIGNED_SLOT" ||
      error.code === "STANDARD_TEMPLATE_ALREADY_EXISTS" ||
      error.code === "UNPUBLISHED_COURSE_OFFERING"
    ) {
      return res.status(409).json({
        error: {
          code: error.code,
          message: error.message,
        },
      });
    }

    next(error);
  }
}

export async function listStandardScheduleTemplatesController(
  req,
  res,
  next,
) {
  try {
    const { termId, page, pageSize } = req.validated.query;

    const result = await listStandardScheduleTemplatesByTerm(
      termId,
      page,
      pageSize,
    );

    return res.status(200).json({
      data: result.templates,
      meta: result.meta,
    });
  } catch (error) {
    next(error);
  }
}

export async function updateStandardScheduleTemplatePublicationController(
  req,
  res,
  next,
) {
  try {
    const template =
      await updateStandardScheduleTemplatePublication(
        req.validated.params.templateId,
        req.validated.body.publicationStatus,
      );

    return res.status(200).json({
      data: template,
    });
  } catch (error) {
    if (
      error.code === "STANDARD_TEMPLATE_NOT_FOUND" ||
      error.code === "COURSE_OFFERING_NOT_FOUND"
    ) {
      return res.status(404).json({
        error: {
          code: error.code,
          message: error.message,
        },
      });
    }

    if (
      error.code === "COURSE_OFFERING_TERM_MISMATCH" ||
      error.code === "INVALID_ASSIGNED_SLOT" ||
      error.code === "UNPUBLISHED_COURSE_OFFERING"
    ) {
      return res.status(409).json({
        error: {
          code: error.code,
          message: error.message,
        },
      });
    }

    next(error);
  }
}