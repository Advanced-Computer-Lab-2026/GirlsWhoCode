import { AcademicTerm } from "../models/AcademicTerm.js";
import { CourseOffering } from "../models/CourseOffering.js";
import { Schedule } from "../models/Schedule.js";
import { StandardScheduleTemplate } from "../models/StandardScheduleTemplate.js";
import { Student } from "../models/Student.js";
import { SwapRequest } from "../models/SwapRequest.js";

import {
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
      "Only Normal Students can submit whole-schedule swap requests.",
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