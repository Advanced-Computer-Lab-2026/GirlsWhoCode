import mongoose from "mongoose";
import { createStudentInAppNotification } from "./studentFeatureService.js";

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

async function requireNormalStudent(studentId, session = null) {
  const student = await Student.findById(studentId)
    .select(
      "_id userId studentType studentNumber major currentSemester",
    )
    .session(session)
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

async function requireSwapTerm(termId, session = null) {
  const term = await AcademicTerm.findById(termId)
    .select(
      "_id academicYear season wholeScheduleSwapDeadline",
    )
    .session(session)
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
  session = null,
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
    .session(session)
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
  const session = await mongoose.startSession();
  try {
    await session.withTransaction(async () => {
      const currentTerm = await requireSwapTerm(term._id, session);
      if (!currentTerm.wholeScheduleSwapDeadline || !isWholeScheduleSwapDeadlineOpen(new Date(), currentTerm.wholeScheduleSwapDeadline)) {
        throw swapError(409, "SWAP_DEADLINE_PASSED", "The whole-schedule swap deadline has passed.");
      }
      [request] = await SwapRequest.create([{
        requesterStudentId: student._id,
        academicTermId: term._id,
        sourceTemplateId: sourceTemplate._id,
        desiredTemplateIds: uniqueDesiredIds,
        status: "OPEN",
        submittedAt: new Date(),
      }], { session });
      const schedules = await Schedule.find({
        academicTermId: term._id, scheduleType: "STANDARD", state: "PROCESSED",
        standardTemplateId: { $in: uniqueDesiredIds }, studentId: { $ne: student._id },
      }).select("studentId").session(session).lean();
      const candidates = await Student.find({
        _id: { $in: schedules.map((schedule) => schedule.studentId) }, studentType: "NORMAL",
      }).select("_id userId").session(session).lean();
      for (const candidate of candidates) {
        // Reuse Req 36's exact eligibility rules within the request transaction.
        let eligible;
        try {
          eligible = await listEligibleSwapRequests({
            actor: "normal_student", currentStudentId: candidate._id, termId: term._id, session,
          });
        } catch (error) {
          if (["PROCESSED_STANDARD_SCHEDULE_REQUIRED", "SCHEDULE_DATA_INCONSISTENT"].includes(error.code)) continue;
          throw error;
        }
        if (!eligible.requests.some((item) => item.id === String(request._id))) continue;
        await createStudentInAppNotification({
          recipientUserId: candidate.userId, type: "GROUP_SWAP_OPEN",
          message: "A whole-schedule group swap is available for your schedule.",
          relatedEntityType: "SwapRequest", relatedEntityId: request._id,
          dedupeKey: `swap:${request._id}:open`, session,
        });
      }
    });
  } catch (error) {
    if (error?.code === 11000 && error?.keyPattern?.requesterStudentId) {
      throw swapError(409, "OPEN_SWAP_REQUEST_EXISTS", "You already have an open whole-schedule swap request.");
    }
    throw error;
  } finally {
    await session.endSession();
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
  session = null,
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
      session,
    );

  const term = await requireSwapTerm(termId, session);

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
    // Notification eligibility checks must not expire requests outside their transaction.
    if (session) {
      throw swapError(409, "SWAP_DEADLINE_PASSED", "The whole-schedule swap deadline has passed.");
    }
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
      session,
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
      .session(session)
      .lean();

  if (!viewerTemplate) {
    throw swapError(
      409,
      "SCHEDULE_DATA_INCONSISTENT",
      "Your assigned published schedule template is unavailable.",
    );
  }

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
      .session(session)
      .lean();

  const eligibleRequests = [];

  for (const request of openRequests) {
    const requesterSchedule =
      await getProcessedScheduleView(
        request.requesterStudentId,
        term._id,
        session,
      );

    if (!requesterSchedule) {
      continue;
    }

    if (
      String(
        requesterSchedule.schedule
          .standardTemplateId,
      ) !==
      String(request.sourceTemplateId)
    ) {
      continue;
    }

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
        .session(session)
        .lean();

    if (!sourceTemplate) {
      continue;
    }

    const desiredTemplates = await StandardScheduleTemplate.find({
      _id: { $in: request.desiredTemplateIds },
      academicTermId: term._id,
    }).select('_id major semester studyGroupNumber').session(session).lean();
    const desiredById = new Map(desiredTemplates.map(template => [String(template._id), template]));

    eligibleRequests.push({
      id: String(request._id),

      status: request.status,

      desiredGroups: request.desiredTemplateIds.map(templateId => {
        const template = desiredById.get(String(templateId));
        return template
          ? { templateId: String(template._id), ...toGroupSnapshot(template) }
          : { templateId: String(templateId), studyGroupNumber: null };
      }),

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

function toGroupSnapshot(template) {
  return {
    major: template.major,
    semester: template.semester,
    studyGroupNumber: template.studyGroupNumber,
  };
}

async function getOfferingCourseCodeMap(
  schedules,
  termId,
  session,
) {
  const offeringIds = [
    ...new Set(
      schedules.flatMap((schedule) =>
        schedule.courseAssignments.map(
          (assignment) =>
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
    .session(session)
    .lean();

  if (offerings.length !== offeringIds.length) {
    throw swapError(
      409,
      "SCHEDULE_DATA_INCONSISTENT",
      "One of the schedules contains an unavailable course offering.",
    );
  }

  const courseCodeByOfferingId = new Map();

  for (const offering of offerings) {
    if (!offering.courseId?.courseCode) {
      throw swapError(
        409,
        "SCHEDULE_DATA_INCONSISTENT",
        "One of the schedules contains an unresolved course.",
      );
    }

    courseCodeByOfferingId.set(
      String(offering._id),
      offering.courseId.courseCode,
    );
  }

  return courseCodeByOfferingId;
}

function buildSwappedAssignments({
  recipientAssignments,
  incomingAssignments,
  courseCodeByOfferingId,
}) {
  const recipientByCourseCode = new Map();

  for (const assignment of recipientAssignments) {
    const courseCode = courseCodeByOfferingId.get(
      String(assignment.courseOfferingId),
    );

    if (!courseCode) {
      throw swapError(
        409,
        "SCHEDULE_DATA_INCONSISTENT",
        "A registered course could not be resolved.",
      );
    }

    recipientByCourseCode.set(
      courseCode,
      assignment,
    );
  }

  return incomingAssignments.map(
    (incomingAssignment) => {
      const courseCode = courseCodeByOfferingId.get(
        String(
          incomingAssignment.courseOfferingId,
        ),
      );

      const recipientAssignment =
        recipientByCourseCode.get(courseCode);

      if (!recipientAssignment) {
        throw swapError(
          409,
          "REGISTERED_COURSES_CHANGED",
          "The students no longer have the same registered courses.",
        );
      }

      return {
        courseOfferingId:
          incomingAssignment.courseOfferingId,

        assignedSlotIds:
          incomingAssignment.assignedSlotIds,

        selectionType:
          recipientAssignment.selectionType,

        addedByExtraHoursRequestId:
          recipientAssignment
            .addedByExtraHoursRequestId ??
          null,
      };
    },
  );
}

/*
 * Requirement 37:
 * Complete an eligible whole-schedule swap.
 */
export async function completeSwapRequest({
  actor,
  currentStudentId,
  requestId,
}) {
  if (actor !== "normal_student") {
    throw swapError(
      403,
      "FORBIDDEN",
      "Only Normal Students can complete whole-schedule swap requests.",
    );
  }

  if (!currentStudentId) {
    throw swapError(
      403,
      "STUDENT_PROFILE_REQUIRED",
      "A Normal Student profile is required.",
    );
  }

  const initialRequest = await SwapRequest.findById(
    requestId,
  )
    .select(
      "_id academicTermId requesterStudentId status",
    )
    .lean();

  if (!initialRequest) {
    throw swapError(
      404,
      "SWAP_REQUEST_NOT_FOUND",
      "The whole-schedule swap request was not found.",
    );
  }

  if (initialRequest.status !== "OPEN") {
    throw swapError(
      409,
      "SWAP_REQUEST_NOT_OPEN",
      "This whole-schedule swap request is no longer open.",
    );
  }

  const initialTerm = await requireSwapTerm(
    initialRequest.academicTermId,
  );

  if (
    !initialTerm.wholeScheduleSwapDeadline ||
    !isWholeScheduleSwapDeadlineOpen(
      new Date(),
      initialTerm.wholeScheduleSwapDeadline,
    )
  ) {
    await SwapRequest.updateOne(
      {
        _id: initialRequest._id,
        status: "OPEN",
      },
      {
        $set: {
          status: "EXPIRED",
        },
      },
    );

    throw swapError(
      409,
      "SWAP_DEADLINE_PASSED",
      "The whole-schedule swap deadline has passed.",
    );
  }

  if (
    String(initialRequest.requesterStudentId) ===
    String(currentStudentId)
  ) {
    throw swapError(
      409,
      "SELF_COMPLETION_NOT_ALLOWED",
      "You cannot complete your own whole-schedule swap request.",
    );
  }

  const session = await mongoose.startSession();

  let result;

  try {
    await session.withTransaction(async () => {
      const request = await SwapRequest.findOne({
        _id: requestId,
        status: "OPEN",
      })
        .session(session)
        .lean();

      if (!request) {
        throw swapError(
          409,
          "SWAP_REQUEST_NOT_OPEN",
          "This whole-schedule swap request is no longer open.",
        );
      }

      if (
        String(request.requesterStudentId) ===
        String(currentStudentId)
      ) {
        throw swapError(
          409,
          "SELF_COMPLETION_NOT_ALLOWED",
          "You cannot complete your own whole-schedule swap request.",
        );
      }

      const term = await AcademicTerm.findById(
        request.academicTermId,
      )
        .select(
          "_id wholeScheduleSwapDeadline",
        )
        .session(session)
        .lean();

      if (!term) {
        throw swapError(
          404,
          "TERM_NOT_FOUND",
          "No academic term was found for this request.",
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

      const students = await Student.find({
        _id: {
          $in: [
            request.requesterStudentId,
            currentStudentId,
          ],
        },
        studentType: "NORMAL",
      })
        .select("_id userId studentType")
        .session(session)
        .lean();

      if (students.length !== 2) {
        throw swapError(
          409,
          "NORMAL_STUDENTS_REQUIRED",
          "Both students must still be Normal Students.",
        );
      }

      const requesterSchedule =
        await Schedule.findOne({
          studentId:
            request.requesterStudentId,
          academicTermId:
            request.academicTermId,
          scheduleType: "STANDARD",
          state: "PROCESSED",
        })
          .session(session)
          .lean();

      const completerSchedule =
        await Schedule.findOne({
          studentId: currentStudentId,
          academicTermId:
            request.academicTermId,
          scheduleType: "STANDARD",
          state: "PROCESSED",
        })
          .session(session)
          .lean();

      if (
        !requesterSchedule ||
        !requesterSchedule.standardTemplateId ||
        !completerSchedule ||
        !completerSchedule.standardTemplateId
      ) {
        throw swapError(
          409,
          "PROCESSED_STANDARD_SCHEDULE_REQUIRED",
          "Both students must have processed standard schedules.",
        );
      }

      if (
        String(
          requesterSchedule.standardTemplateId,
        ) !== String(request.sourceTemplateId)
      ) {
        throw swapError(
          409,
          "REQUESTER_GROUP_CHANGED",
          "The requester's current group has changed since this request was submitted.",
        );
      }

      const completerTemplateId = String(
        completerSchedule.standardTemplateId,
      );

      const desiredTemplateIds =
        request.desiredTemplateIds.map(String);

      if (
        !desiredTemplateIds.includes(
          completerTemplateId,
        )
      ) {
        throw swapError(
          409,
          "COMPLETER_GROUP_NOT_ELIGIBLE",
          "Your current group is not one of the requester's desired groups.",
        );
      }

      const templates =
        await StandardScheduleTemplate.find({
          _id: {
            $in: [
              requesterSchedule
                .standardTemplateId,
              completerSchedule
                .standardTemplateId,
            ],
          },
          academicTermId:
            request.academicTermId,
          publicationStatus: "PUBLISHED",
        })
          .select(
            "_id major semester studyGroupNumber publicationStatus",
          )
          .session(session)
          .lean();

      if (templates.length !== 2) {
        throw swapError(
          409,
          "SCHEDULE_DATA_INCONSISTENT",
          "One of the assigned schedule templates is unavailable.",
        );
      }

      const templateById = new Map(
        templates.map((template) => [
          String(template._id),
          template,
        ]),
      );

      const requesterTemplate =
        templateById.get(
          String(
            requesterSchedule.standardTemplateId,
          ),
        );

      const completerTemplate =
        templateById.get(
          String(
            completerSchedule.standardTemplateId,
          ),
        );

      if (
        !requesterTemplate ||
        !completerTemplate
      ) {
        throw swapError(
          409,
          "SCHEDULE_DATA_INCONSISTENT",
          "The assigned schedule templates could not be resolved.",
        );
      }

      const courseCodeByOfferingId =
        await getOfferingCourseCodeMap(
          [
            requesterSchedule,
            completerSchedule,
          ],
          request.academicTermId,
          session,
        );

      const requesterCodes =
        requesterSchedule.courseAssignments.map(
          (assignment) =>
            courseCodeByOfferingId.get(
              String(
                assignment.courseOfferingId,
              ),
            ),
        );

      const completerCodes =
        completerSchedule.courseAssignments.map(
          (assignment) =>
            courseCodeByOfferingId.get(
              String(
                assignment.courseOfferingId,
              ),
            ),
        );

      if (
        requesterCodes.some(
          (code) => !code,
        ) ||
        completerCodes.some(
          (code) => !code,
        ) ||
        !sameCourseCodeSet(
          requesterCodes,
          completerCodes,
        )
      ) {
        throw swapError(
          409,
          "REGISTERED_COURSES_CHANGED",
          "The students no longer have the same registered courses.",
        );
      }

      const requesterNewAssignments =
        buildSwappedAssignments({
          recipientAssignments:
            requesterSchedule.courseAssignments,
          incomingAssignments:
            completerSchedule.courseAssignments,
          courseCodeByOfferingId,
        });

      const completerNewAssignments =
        buildSwappedAssignments({
          recipientAssignments:
            completerSchedule.courseAssignments,
          incomingAssignments:
            requesterSchedule.courseAssignments,
          courseCodeByOfferingId,
        });

      const requesterUpdate =
        await Schedule.updateOne(
          {
            _id: requesterSchedule._id,
            state: "PROCESSED",
            standardTemplateId:
              requesterSchedule
                .standardTemplateId,
          },
          {
            $set: {
              standardTemplateId:
                completerSchedule
                  .standardTemplateId,
              courseAssignments:
                requesterNewAssignments,
            },
            $inc: {
              version: 1,
            },
          },
          {
            session,
          },
        );

      const completerUpdate =
        await Schedule.updateOne(
          {
            _id: completerSchedule._id,
            state: "PROCESSED",
            standardTemplateId:
              completerSchedule
                .standardTemplateId,
          },
          {
            $set: {
              standardTemplateId:
                requesterSchedule
                  .standardTemplateId,
              courseAssignments:
                completerNewAssignments,
            },
            $inc: {
              version: 1,
            },
          },
          {
            session,
          },
        );

      if (
        requesterUpdate.modifiedCount !== 1 ||
        completerUpdate.modifiedCount !== 1
      ) {
        throw swapError(
          409,
          "SCHEDULE_CHANGED",
          "One of the schedules changed while the swap was being completed. Please try again.",
        );
      }

      const completedAt = new Date();

      const completionGroupSnapshot = {
        requesterFrom:
          toGroupSnapshot(
            requesterTemplate,
          ),

        completerFrom:
          toGroupSnapshot(
            completerTemplate,
          ),

        requesterTo:
          toGroupSnapshot(
            completerTemplate,
          ),

        completerTo:
          toGroupSnapshot(
            requesterTemplate,
          ),
      };

      const requestUpdate =
        await SwapRequest.updateOne(
          {
            _id: request._id,
            status: "OPEN",
          },
          {
            $set: {
              status: "COMPLETED",

              completedByStudentId:
                currentStudentId,

              completedDesiredTemplateId:
                completerTemplate._id,

              completionGroupSnapshot,

              completedAt,
            },
          },
          {
            session,
          },
        );

      if (requestUpdate.modifiedCount !== 1) {
        throw swapError(
          409,
          "SWAP_REQUEST_NOT_OPEN",
          "This whole-schedule swap request was already completed or is no longer open.",
        );
      }

      for (const student of students) {
        await createStudentInAppNotification({
          recipientUserId: student.userId, type: "GROUP_SWAP_COMPLETED",
          message: "Your whole-schedule group swap has been completed.",
          relatedEntityType: "SwapRequest", relatedEntityId: request._id,
          dedupeKey: `swap:${request._id}:completed`, session,
        });
      }

      result = {
        request: {
          id: String(request._id),
          status: "COMPLETED",
          completedAt,

          groups: {
            requesterFrom:
              completionGroupSnapshot
                .requesterFrom,

            requesterTo:
              completionGroupSnapshot
                .requesterTo,

            yourFrom:
              completionGroupSnapshot
                .completerFrom,

            yourTo:
              completionGroupSnapshot
                .completerTo,
          },
        },
      };
    });

    return result;
  } finally {
    await session.endSession();
  }
}

/*
 * Requirement 38:
 * View the logged-in Normal Student's own
 * whole-schedule swap request history.
 */
export async function listMySwapRequests({
  actor,
  currentStudentId,
  termId,
}) {
  if (actor !== "normal_student") {
    throw swapError(
      403,
      "FORBIDDEN",
      "Only Normal Students can view whole-schedule swap request history.",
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

  /*
   * Persist this student's expired OPEN requests
   * before returning history.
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
        requesterStudentId: student._id,
        academicTermId: term._id,
        status: "OPEN",
      },
      {
        $set: {
          status: "EXPIRED",
        },
      },
    );
  }

  const requests = await SwapRequest.find({
    academicTermId: term._id,
    $or: [
      { requesterStudentId: student._id },
      { completedByStudentId: student._id, status: 'COMPLETED' },
    ],
  })
    .sort({
      submittedAt: -1,
      _id: -1,
    })
    .lean();

  if (!requests.length) {
    return {
      termId: String(term._id),
      requests: [],
    };
  }

  const templateIds = [
    ...new Set(
      requests.flatMap((request) => [
        String(request.sourceTemplateId),

        ...request.desiredTemplateIds.map(
          String,
        ),

        ...(request.completedDesiredTemplateId
          ? [
              String(
                request.completedDesiredTemplateId,
              ),
            ]
          : []),
      ]),
    ),
  ];

  const templates =
    await StandardScheduleTemplate.find({
      _id: {
        $in: templateIds,
      },
      academicTermId: term._id,
    })
      .select(
        "_id major semester studyGroupNumber",
      )
      .lean();

  const templateById = new Map(
    templates.map((template) => [
      String(template._id),
      template,
    ]),
  );

  function groupFromTemplateId(templateId) {
    const template = templateById.get(
      String(templateId),
    );

    if (!template) {
      return null;
    }

    return {
      templateId: String(template._id),
      major: template.major,
      semester: template.semester,
      studyGroupNumber:
        template.studyGroupNumber,
    };
  }

  const history = requests.map((request) => {
    const isRequester = String(request.requesterStudentId) === String(student._id);
    const desiredGroup = templateId => groupFromTemplateId(templateId)
      ?? { templateId: String(templateId), studyGroupNumber: null };
    const item = {
      id: String(request._id),
      status: request.status,
      participantRole: isRequester ? 'REQUESTER' : 'COMPLETER',
      // These are the requester's original options, not the viewer's final movement.
      desiredGroups: request.desiredTemplateIds.map(desiredGroup),
      submittedAt: request.submittedAt,
      completedAt:
        request.completedAt ?? null,
      withdrawnAt:
        request.withdrawnAt ?? null,
    };

    /*
     * Completed swaps use the immutable snapshot
     * so later template edits do not alter history.
     */
    if (
      request.status === "COMPLETED" &&
      request.completionGroupSnapshot
    ) {
      item.sourceGroup = {
        ...request.completionGroupSnapshot
          [isRequester ? 'requesterFrom' : 'completerFrom'],
      };

      // The chosen option has an immutable snapshot; unchosen options only have IDs.
      item.desiredGroups = request.desiredTemplateIds.map(templateId =>
        String(templateId) === String(request.completedDesiredTemplateId)
          ? { templateId: String(templateId), ...request.completionGroupSnapshot.requesterTo }
          : desiredGroup(templateId),
      );

      item.completedGroup = {
        ...request.completionGroupSnapshot
          [isRequester ? 'requesterTo' : 'completerTo'],
      };

      return item;
    }

    item.sourceGroup =
      groupFromTemplateId(
        isRequester ? request.sourceTemplateId : request.completedDesiredTemplateId,
      );

    item.completedGroup =
      request.completedDesiredTemplateId
        ? groupFromTemplateId(
            isRequester ? request.completedDesiredTemplateId : request.sourceTemplateId,
          )
        : null;

    return item;
  });

  return {
    termId: String(term._id),
    requests: history,
  };
}

export async function withdrawSwapRequest({ currentStudentId, requestId }) {
  const student = await requireNormalStudent(currentStudentId);
  const ownedRequest = { _id: requestId, requesterStudentId: student._id };
  const request = await SwapRequest.findOne(ownedRequest).select('academicTermId status').lean();
  if (!request) throw swapError(404, 'REQUEST_NOT_FOUND', 'No swap request was found.');
  if (request.status !== 'OPEN') {
    throw swapError(409, 'REQUEST_NOT_OPEN', 'Only open swap requests can be withdrawn.');
  }

  const term = await requireSwapTerm(request.academicTermId);
  const now = new Date();
  const expired = !isWholeScheduleSwapDeadlineOpen(now, term.wholeScheduleSwapDeadline);
  const result = await SwapRequest.updateOne(
    { ...ownedRequest, status: 'OPEN' },
    { $set: expired ? { status: 'EXPIRED' } : { status: 'WITHDRAWN', withdrawnAt: now } },
  );
  if (expired || !result.modifiedCount) {
    throw swapError(409, 'REQUEST_NOT_OPEN', 'Only open swap requests can be withdrawn.');
  }
  return { id: requestId, status: 'WITHDRAWN' };
}
