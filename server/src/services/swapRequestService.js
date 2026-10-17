import { AcademicTerm } from "../models/AcademicTerm.js";
import { CourseOffering } from "../models/CourseOffering.js";
import { Schedule } from "../models/Schedule.js";
import { StandardScheduleTemplate } from "../models/StandardScheduleTemplate.js";
import { Student } from "../models/Student.js";
import { SwapRequest } from "../models/SwapRequest.js";

import {
  clockTimeToMinutes,
  findDaysOff,
  isWholeScheduleSwapDeadlineOpen,
  sameCourseCodeSet,
} from "./studentFeaturePolicy.js";

function swapError(status, code, message) {
  const error = new Error(message);
  error.status = status;
  error.code = code;
  return error;
}

async function requireNormalStudent(studentId) {
  const student = await Student.findById(studentId)
    .select(
      "_id userId studentType studentNumber major currentSemester",
    )
    .lean();

  if (!student) {
    throw swapError(
      404,
      "STUDENT_NOT_FOUND",
      "No student was found.",
    );
  }

  if (student.studentType !== "NORMAL") {
    throw swapError(
      403,
      "NORMAL_STUDENT_REQUIRED",
      "Only Normal Students can use whole-schedule swap requests.",
    );
  }

  return student;
}

async function requireSwapTerm(termId) {
  const term = await AcademicTerm.findById(termId)
    .select(
      "_id academicYear season wholeScheduleSwapDeadline",
    )
    .lean();

  if (!term) {
    throw swapError(
      404,
      "TERM_NOT_FOUND",
      "No academic term was found for this ID.",
    );
  }

  return term;
}

async function requireProcessedStandardSchedule(
  studentId,
  termId,
) {
  const schedule = await Schedule.findOne({
    studentId,
    academicTermId: termId,
  })
    .select(
      "_id studentId academicTermId scheduleType state standardTemplateId courseAssignments",
    )
    .lean();

  if (
    !schedule ||
    schedule.scheduleType !== "STANDARD" ||
    schedule.state !== "PROCESSED" ||
    !schedule.standardTemplateId
  ) {
    throw swapError(
      409,
      "PROCESSED_STANDARD_SCHEDULE_REQUIRED",
      "A processed standard schedule is required to submit a whole-schedule swap request.",
    );
  }

  return schedule;
}

async function getCourseCodesForAssignments(
  courseAssignments,
  termId,
) {
  if (!courseAssignments?.length) {
    throw swapError(
      409,
      "SCHEDULE_DATA_INCONSISTENT",
      "The schedule does not contain any registered courses.",
    );
  }

  const offeringIds = [
    ...new Set(
      courseAssignments
        .map((assignment) =>
          String(assignment.courseOfferingId),
        )
        .filter(Boolean),
    ),
  ];

  const offerings = await CourseOffering.find({
    _id: { $in: offeringIds },
    academicTermId: termId,
    isPublished: true,
  })
    .populate({
      path: "courseId",
      select: "_id courseCode",
    })
    .select("_id academicTermId courseId")
    .lean();

  if (offerings.length !== offeringIds.length) {
    throw swapError(
      409,
      "SCHEDULE_DATA_INCONSISTENT",
      "The schedule contains an unavailable course offering.",
    );
  }

  const codes = offerings
    .map((offering) => offering.courseId?.courseCode)
    .filter(Boolean);

  if (codes.length !== offerings.length) {
    throw swapError(
      409,
      "SCHEDULE_DATA_INCONSISTENT",
      "The schedule contains an unresolved course.",
    );
  }

  return codes;
}

async function expireExistingOpenRequest(
  requesterStudentId,
) {
  const existingRequest = await SwapRequest.findOne({
    requesterStudentId,
    status: "OPEN",
  })
    .select("_id academicTermId status")
    .lean();

  if (!existingRequest) {
    return null;
  }

  const existingTerm = await AcademicTerm.findById(
    existingRequest.academicTermId,
  )
    .select("_id wholeScheduleSwapDeadline")
    .lean();

  const deadlineStillOpen =
    existingTerm?.wholeScheduleSwapDeadline &&
    isWholeScheduleSwapDeadlineOpen(
      new Date(),
      existingTerm.wholeScheduleSwapDeadline,
    );

  if (deadlineStillOpen) {
    return existingRequest;
  }

  await SwapRequest.updateOne(
    {
      _id: existingRequest._id,
      status: "OPEN",
    },
    {
      $set: {
        status: "EXPIRED",
      },
    },
  );

  return null;
}

async function validateDesiredTemplates({
  desiredTemplateIds,
  sourceTemplateId,
  termId,
  currentCourseCodes,
}) {
  if (
    !Array.isArray(desiredTemplateIds) ||
    desiredTemplateIds.length === 0
  ) {
    throw swapError(
      400,
      "DESIRED_GROUP_REQUIRED",
      "Select at least one desired destination group.",
    );
  }

  const uniqueDesiredIds = [
    ...new Set(
      desiredTemplateIds.map((id) => String(id)),
    ),
  ];

  if (
    uniqueDesiredIds.some(
      (id) => id === String(sourceTemplateId),
    )
  ) {
    throw swapError(
      400,
      "CURRENT_GROUP_NOT_ALLOWED",
      "Your current study group cannot be selected as a desired destination group.",
    );
  }

  const templates =
    await StandardScheduleTemplate.find({
      _id: { $in: uniqueDesiredIds },
      academicTermId: termId,
      publicationStatus: "PUBLISHED",
    })
      .select(
        "_id academicTermId publicationStatus major semester studyGroupNumber courseAssignments",
      )
      .lean();

  if (templates.length !== uniqueDesiredIds.length) {
    throw swapError(
      400,
      "INVALID_DESIRED_GROUP",
      "One or more selected destination groups are unavailable or unpublished.",
    );
  }

  const offeringIds = [
    ...new Set(
      templates.flatMap((template) =>
        template.courseAssignments.map((assignment) =>
          String(assignment.courseOfferingId),
        ),
      ),
    ),
  ];

  const offerings = await CourseOffering.find({
    _id: { $in: offeringIds },
    academicTermId: termId,
    isPublished: true,
  })
    .populate({
      path: "courseId",
      select: "_id courseCode",
    })
    .select("_id academicTermId courseId")
    .lean();

  const offeringById = new Map(
    offerings.map((offering) => [
      String(offering._id),
      offering,
    ]),
  );

  for (const template of templates) {
    const candidateCodes = [];

    for (const assignment of template.courseAssignments) {
      const offering = offeringById.get(
        String(assignment.courseOfferingId),
      );

      if (!offering?.courseId?.courseCode) {
        throw swapError(
          400,
          "INVALID_DESIRED_GROUP",
          "One or more selected destination groups contain unavailable course offerings.",
        );
      }

      candidateCodes.push(
        offering.courseId.courseCode,
      );
    }

    if (
      !sameCourseCodeSet(
        currentCourseCodes,
        candidateCodes,
      )
    ) {
      throw swapError(
        400,
        "INCOMPATIBLE_DESIRED_GROUP",
        `Study Group ${template.studyGroupNumber} does not contain the same registered courses as your current schedule.`,
      );
    }
  }

  return {
    uniqueDesiredIds,
    templates,
  };
}

/*
 * Req 36 helper:
 * Loads a Normal Student's processed STANDARD schedule
 * together with the exact courses and assigned slots.
 */
async function getProcessedScheduleView(
  studentId,
  termId,
) {
  const schedule = await Schedule.findOne({
    studentId,
    academicTermId: termId,
    scheduleType: "STANDARD",
    state: "PROCESSED",
  })
    .populate({
      path: "courseAssignments.courseOfferingId",
      select:
        "_id academicTermId isPublished courseId slots",
      populate: {
        path: "courseId",
        select:
          "_id courseCode name creditHours",
      },
    })
    .lean();

  if (!schedule || !schedule.standardTemplateId) {
    return null;
  }

  const courses = [];

  for (const assignment of schedule.courseAssignments) {
    const offering =
      assignment.courseOfferingId;

    if (
      !offering ||
      String(offering.academicTermId) !==
        String(termId) ||
      offering.isPublished !== true ||
      !offering.courseId
    ) {
      return null;
    }

    const assignedSlotIds = new Set(
      assignment.assignedSlotIds.map(String),
    );

    const slots = [];

    for (const slot of offering.slots) {
      if (
        !assignedSlotIds.has(String(slot._id))
      ) {
        continue;
      }

      let startMinute;
      let endMinute;

      try {
        startMinute = clockTimeToMinutes(
          slot.startTime,
        );

        endMinute = clockTimeToMinutes(
          slot.endTime,
        );
      } catch {
        return null;
      }

      if (endMinute <= startMinute) {
        return null;
      }

      slots.push({
        slotId: String(slot._id),
        type: slot.type,
        groupNumber: slot.groupNumber,
        day: slot.day,
        startMinute,
        endMinute,
        room: slot.room,
      });
    }

    if (
      slots.length !==
      assignedSlotIds.size
    ) {
      return null;
    }

    courses.push({
      courseOfferingId: String(
        offering._id,
      ),
      courseCode:
        offering.courseId.courseCode,
      courseName: offering.courseId.name,
      creditHours:
        offering.courseId.creditHours,
      selectionType:
        assignment.selectionType,
      slots,
    });
  }

  if (!courses.length) {
    return null;
  }

  return {
    schedule,
    courses,
    courseCodes: courses.map(
      (course) => course.courseCode,
    ),
    daysOff: findDaysOff(courses),
  };
}

/*
 * Requirement 35:
 * Submit a whole-schedule swap request.
 */
export async function submitSwapRequest({
  actor,
  currentStudentId,
  termId,
  desiredTemplateIds,
}) {
  if (actor !== "normal_student") {
    throw swapError(
      403,
      "FORBIDDEN",
      "Only Normal Students can submit whole-schedule swap requests.",
    );
  }

  if (!currentStudentId) {
    throw swapError(
      403,
      "STUDENT_PROFILE_REQUIRED",
      "A Normal Student profile is required.",
    );
  }

  const student =
    await requireNormalStudent(currentStudentId);

  const term = await requireSwapTerm(termId);

  const existingOpenRequest =
    await expireExistingOpenRequest(student._id);

  if (existingOpenRequest) {
    throw swapError(
      409,
      "OPEN_SWAP_REQUEST_EXISTS",
      "You already have an open whole-schedule swap request.",
    );
  }

  if (
    !term.wholeScheduleSwapDeadline ||
    !isWholeScheduleSwapDeadlineOpen(
      new Date(),
      term.wholeScheduleSwapDeadline,
    )
  ) {
    throw swapError(
      409,
      "SWAP_DEADLINE_PASSED",
      "The whole-schedule swap deadline has passed.",
    );
  }

  const schedule =
    await requireProcessedStandardSchedule(
      student._id,
      term._id,
    );

  const sourceTemplate =
    await StandardScheduleTemplate.findOne({
      _id: schedule.standardTemplateId,
      academicTermId: term._id,
      publicationStatus: "PUBLISHED",
    })
      .select(
        "_id major semester studyGroupNumber publicationStatus",
      )
      .lean();

  if (!sourceTemplate) {
    throw swapError(
      409,
      "SCHEDULE_DATA_INCONSISTENT",
      "Your assigned standard schedule template is unavailable.",
    );
  }

  const currentCourseCodes =
    await getCourseCodesForAssignments(
      schedule.courseAssignments,
      term._id,
    );

  const { uniqueDesiredIds, templates } =
    await validateDesiredTemplates({
      desiredTemplateIds,
      sourceTemplateId: sourceTemplate._id,
      termId: term._id,
      currentCourseCodes,
    });

  let request;

  try {
    request = await SwapRequest.create({
      requesterStudentId: student._id,
      academicTermId: term._id,
      sourceTemplateId: sourceTemplate._id,
      desiredTemplateIds: uniqueDesiredIds,
      status: "OPEN",
      submittedAt: new Date(),
    });
  } catch (error) {
    if (error?.code === 11000) {
      throw swapError(
        409,
        "OPEN_SWAP_REQUEST_EXISTS",
        "You already have an open whole-schedule swap request.",
      );
    }

    throw error;
  }

  return {
    request: {
      id: String(request._id),
      status: request.status,

      term: {
        id: String(term._id),
        academicYear: term.academicYear,
        season: term.season,
        wholeScheduleSwapDeadline:
          term.wholeScheduleSwapDeadline,
      },

      sourceGroup: {
        templateId: String(sourceTemplate._id),
        major: sourceTemplate.major,
        semester: sourceTemplate.semester,
        studyGroupNumber:
          sourceTemplate.studyGroupNumber,
      },

      desiredGroups: templates
        .map((template) => ({
          templateId: String(template._id),
          major: template.major,
          semester: template.semester,
          studyGroupNumber:
            template.studyGroupNumber,
        }))
        .sort(
          (a, b) =>
            a.studyGroupNumber -
            b.studyGroupNumber,
        ),

      submittedAt: request.submittedAt,
    },
  };
}

/*
 * Requirement 36:
 * List OPEN whole-schedule swap requests that the
 * logged-in Normal Student is eligible to complete.
 *
 * Requester identity is deliberately NOT returned.
 */
export async function listEligibleSwapRequests({
  actor,
  currentStudentId,
  termId,
}) {
  if (actor !== "normal_student") {
    throw swapError(
      403,
      "FORBIDDEN",
      "Only Normal Students can view eligible whole-schedule swap requests.",
    );
  }

  if (!currentStudentId) {
    throw swapError(
      403,
      "STUDENT_PROFILE_REQUIRED",
      "A Normal Student profile is required.",
    );
  }

  const viewer =
    await requireNormalStudent(
      currentStudentId,
    );

  const term = await requireSwapTerm(termId);

  /*
   * Once the deadline passes, OPEN requests for
   * this term must be persisted as EXPIRED.
   */
  if (
    !term.wholeScheduleSwapDeadline ||
    !isWholeScheduleSwapDeadlineOpen(
      new Date(),
      term.wholeScheduleSwapDeadline,
    )
  ) {
    await SwapRequest.updateMany(
      {
        academicTermId: term._id,
        status: "OPEN",
      },
      {
        $set: {
          status: "EXPIRED",
        },
      },
    );

    return {
      termId: String(term._id),
      requests: [],
    };
  }

  const viewerSchedule =
    await getProcessedScheduleView(
      viewer._id,
      term._id,
    );

  if (!viewerSchedule) {
    throw swapError(
      409,
      "PROCESSED_STANDARD_SCHEDULE_REQUIRED",
      "A processed standard schedule is required to view eligible swap requests.",
    );
  }

  const viewerTemplate =
    await StandardScheduleTemplate.findOne({
      _id:
        viewerSchedule.schedule
          .standardTemplateId,

      academicTermId: term._id,

      publicationStatus: "PUBLISHED",
    })
      .select(
        "_id major semester studyGroupNumber",
      )
      .lean();

  if (!viewerTemplate) {
    throw swapError(
      409,
      "SCHEDULE_DATA_INCONSISTENT",
      "Your assigned published schedule template is unavailable.",
    );
  }

  /*
   * The viewer can see a request only when their
   * current template is one of the requester's
   * desired destination templates.
   */
  const openRequests =
    await SwapRequest.find({
      academicTermId: term._id,
      status: "OPEN",

      requesterStudentId: {
        $ne: viewer._id,
      },

      desiredTemplateIds:
        viewerTemplate._id,
    })
      .sort({
        submittedAt: 1,
        _id: 1,
      })
      .lean();

  const eligibleRequests = [];

  for (const request of openRequests) {
    const requesterSchedule =
      await getProcessedScheduleView(
        request.requesterStudentId,
        term._id,
      );

    if (!requesterSchedule) {
      continue;
    }

    /*
     * If the requester has moved to another template
     * since submitting, this OPEN request is no longer
     * eligible for completion.
     */
    if (
      String(
        requesterSchedule.schedule
          .standardTemplateId,
      ) !==
      String(request.sourceTemplateId)
    ) {
      continue;
    }

    /*
     * Both students must still have the exact same
     * registered course-code set.
     */
    if (
      !sameCourseCodeSet(
        viewerSchedule.courseCodes,
        requesterSchedule.courseCodes,
      )
    ) {
      continue;
    }

    const sourceTemplate =
      await StandardScheduleTemplate.findOne({
        _id: request.sourceTemplateId,
        academicTermId: term._id,
        publicationStatus: "PUBLISHED",
      })
        .select(
          "_id major semester studyGroupNumber",
        )
        .lean();

    if (!sourceTemplate) {
      continue;
    }

    eligibleRequests.push({
      id: String(request._id),

      status: request.status,

      submittedAt:
        request.submittedAt,

      requesterCurrentGroup: {
        templateId: String(
          sourceTemplate._id,
        ),

        major: sourceTemplate.major,

        semester:
          sourceTemplate.semester,

        studyGroupNumber:
          sourceTemplate.studyGroupNumber,
      },

      yourCurrentGroup: {
        templateId: String(
          viewerTemplate._id,
        ),

        major: viewerTemplate.major,

        semester:
          viewerTemplate.semester,

        studyGroupNumber:
          viewerTemplate.studyGroupNumber,
      },

      requesterSchedule: {
        daysOff:
          requesterSchedule.daysOff,

        courses:
          requesterSchedule.courses,
      },
    });
  }

  return {
    termId: String(term._id),
    requests: eligibleRequests,
  };
}