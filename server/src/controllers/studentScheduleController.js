import { createAdvisingDraft } from "../services/advisingDraftService.js";
import {
  getRegisteredCourses,
  getRegisteredCourseDetails,
  getStudentScheduleView,
  assignStandardSchedule,
  readStandardScheduleStatuses,
  readStandardScheduleAvailability,
} from "../services/studentScheduleService.js";

import {
  readEligibleSwapGroups,
  readMandatoryCourseCandidates,
  readStudentPreferences,
  updateStudentPreferences,
} from "../services/studentFeatureService.js";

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

    return res.status(200).json({ data: result });
  } catch (error) {
    if (
      error.code === "STUDENT_NOT_FOUND" ||
      error.code === "SCHEDULE_NOT_FOUND" ||
      error.code === "COURSE_OFFERING_NOT_FOUND" ||
      error.code === "COURSE_NOT_FOUND"
    ) {
      return res.status(404).json({
        error: { code: error.code, message: error.message },
      });
    }

    if (error.code === "SCHEDULE_NOT_VISIBLE") {
      return res.status(403).json({
        error: { code: error.code, message: error.message },
      });
    }

    next(error);
  }
}

export async function getMandatoryCourseCandidatesController(req, res, next) {
  try {
   const data = await readMandatoryCourseCandidates({
  actor: req.user.actor,
  userId: req.user.id,
  studentId: req.validated.params.studentId,
  termId: req.validated.query.termId,
});

    return res.status(200).json({
      data,
    });
  } catch (error) {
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
}

export async function getRegisteredCourseDetailsController(req, res, next) {
  try {
    const result = await getRegisteredCourseDetails(
      req.validated.params.studentId,
      req.validated.query.termId,
      req.validated.params.courseOfferingId,
    );

    return res.status(200).json({ data: result });
  } catch (error) {
    if (
      error.code === "STUDENT_NOT_FOUND" ||
      error.code === "SCHEDULE_NOT_FOUND" ||
      error.code === "REGISTERED_COURSE_NOT_FOUND" ||
      error.code === "COURSE_OFFERING_NOT_FOUND" ||
      error.code === "COURSE_NOT_FOUND"
    ) {
      return res.status(404).json({
        error: { code: error.code, message: error.message },
      });
    }

    if (error.code === "SCHEDULE_NOT_VISIBLE") {
      return res.status(403).json({
        error: { code: error.code, message: error.message },
      });
    }

    next(error);
  }
}

export async function getStudentScheduleController(req, res, next) {
  try {
    const result = await getStudentScheduleView({
      actor: req.user.actor,
      currentStudentId: req.user.studentId,
      studentId: req.validated.params.studentId,
      academicTermId: req.validated.query.termId,
    });

    return res.status(200).json({
      data: result,
    });
  } catch (error) {
    if (error.status) {
      return res.status(error.status).json({
        error: { code: error.code, message: error.message },
      });
    }

    next(error);
  }
}

export async function getEligibleSwapGroupsController(req, res, next) {
  try {
    const data = await readEligibleSwapGroups({
      actor: req.user.actor,
      currentStudentId: req.user.studentId,
      studentId: req.validated.params.studentId,
      termId: req.validated.query.termId,
    });

    return res.status(200).json({
      data,
    });
  } catch (error) {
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
}

export async function readStandardScheduleAvailabilityController(req, res, next) {
  try {
    return res.json({ data: await readStandardScheduleAvailability(req.validated.query) });
  } catch (error) {
    if (error.status) {
      return res.status(error.status).json({ error: { code: error.code, message: error.message } });
    }
    next(error);
  }
}

export async function readStandardScheduleStatusesController(req, res, next) {
  try {
    const { termId, studentIds } = req.validated.query;
    return res.json({ data: await readStandardScheduleStatuses(termId, studentIds.split(",")) });
  } catch (error) {
    next(error);
  }
}

// Requirement 30:
// Coordinator assigns/reassigns a Normal Student
// to a published standard schedule template.
export async function assignStandardScheduleController(
  req,
  res,
  next,
) {
  try {
    const data = await assignStandardSchedule({
      studentId: req.validated.params.studentId,
      academicTermId: req.validated.body.termId,
      templateId: req.validated.body.templateId,
      mode: req.validated.body.mode,
      expectedRevision: req.validated.body.expectedRevision,
      templateUpdatedAt: req.validated.body.templateUpdatedAt,
    });

    return res.status(200).json({
      data,
    });
  } catch (error) {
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
}

export async function getStudentPreferencesController(req, res, next) {
  try {
    const data = await readStudentPreferences({
      actor: req.user.actor,
      currentStudentId: req.user.studentId,
      studentId: req.validated.params.studentId,
      termId: req.validated.query.termId,
    });

    return res.status(200).json({ data });
  } catch (error) {
    if (error.status) {
      return res.status(error.status).json({
        error: { code: error.code, message: error.message },
      });
    }

    next(error);
  }
}

export async function updateStudentPreferencesController(req, res, next) {
  try {
    const data = await updateStudentPreferences({
      actor: req.user.actor,
      currentStudentId: req.user.studentId,
      studentId: req.validated.params.studentId,
      input: req.validated.body,
    });

    return res.status(200).json({ data });
  } catch (error) {
    if (error.status) {
      return res.status(error.status).json({
        error: { code: error.code, message: error.message },
      });
    }

    next(error);
  }
}
// Requirement 62: Advisor/Coordinator creates the initial empty advising draft.
export async function createAdvisingDraftController(req, res, next) {
  try {
    const data = await createAdvisingDraft({
      studentId: req.validated.params.studentId,
      termId: req.validated.body.termId,
    });
    return res.status(201).json({ data });
  } catch (error) {
    if (error.status) {
      return res.status(error.status).json({
        error: { code: error.code, message: error.message },
      });
    }
    next(error);
  }
}
