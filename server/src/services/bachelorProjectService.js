import { loadBachelorAllowance, assertBachelorAllowance } from "./bachelorProjectAllowanceService.js";
import { extraHoursCourseRate } from "./extraHoursPolicy.js";

import { assertSchedulableOffering } from './courseOfferingTimetablePolicy.js';
import mongoose from "mongoose";
import { Student } from "../models/Student.js";
import { Course } from "../models/Course.js";
import { CourseOffering } from "../models/CourseOffering.js";
import { AcademicTerm } from "../models/AcademicTerm.js";
import { ExtraHoursRequest } from "../models/ExtraHoursRequest.js";
import { Schedule } from "../models/Schedule.js";
import { bachelorProjectEligibility } from
  "./advising-directory/advisingAcademicRules.js";
import {
  validateBachelorProjectSelection,
} from "./bachelorProjectPolicy.js";

import {
  prepareBachelorProjectExtraHours,
  createBachelorProjectExtraHoursRequest,
} from "./bachelorProjectExtraHoursService.js";

function fail(status, code, message) {
  const error = new Error(message);
  error.status = status;
  error.code = code;
  throw error;
}

function isProjectCourse(course) {
  // This identification rule must match your approved course catalogue.
  return /bachelor[\s-]*project/i.test(course.name ?? "");
}

async function findBachelorProjectCourse() {
  const courses = await Course.find().lean();

  const projectCourses = courses.filter(isProjectCourse);

  if (projectCourses.length === 0) {
    fail(
      409,
      "BACHELOR_PROJECT_COURSE_MISSING",
      "Bachelor Project course is not configured in the course catalogue.",
    );
  }

  if (projectCourses.length > 1) {
    fail(
      409,
      "MULTIPLE_BACHELOR_PROJECT_COURSES",
      "Multiple Bachelor Project courses were found. The catalogue must identify one project course.",
    );
  }

  const course = projectCourses[0];

  if (Number(course.creditHours) !== 2) {
    fail(
      409,
      "INVALID_PROJECT_CREDIT_HOURS",
      "Bachelor Project must have exactly 2 credit hours.",
    );
  }

  return course;
}

async function loadStudentEligibility(studentId) {
  const student = await Student.findById(studentId).lean();

  if (!student || student.studentType !== "ADVISING") {
    fail(404, "STUDENT_NOT_FOUND", "Advising student not found.");
  }

  const courses = await Course.find().lean();

  const eligibility = bachelorProjectEligibility(student, courses);

  return { student, eligibility };
}

export async function getBachelorProjectOptions({
  studentId,
  termId,
}) {
  const { student, eligibility } =
    await loadStudentEligibility(studentId);

  const terms = await AcademicTerm.find({
    season: { $in: ["WINTER", "SPRING"] },
  }).sort({ termStartDate: -1 }).lean();

  const selectedTerm = termId
    ? terms.find((term) => String(term._id) === termId)
    : null;

  if (termId && !selectedTerm) {
    fail(404, "TERM_NOT_FOUND", "Winter/Spring term not found.");
  }

  let projectOfferings = [];
  let additionalOfferings = [];
  let allowance = null;

  if (selectedTerm) {
    const offerings = await CourseOffering.find({
      academicTermId: selectedTerm._id,
      isPublished: true,
    }).populate("courseId").lean();

    projectOfferings = offerings
      .filter((offering) =>
        offering.courseId && isProjectCourse(offering.courseId)
      )
      .map((offering) => ({
        _id: offering._id,
        courseCode: offering.courseId.courseCode,
        name: offering.courseId.name,
        slots: offering.slots,
      }));

    const attemptedCourses = new Set(student.courseRecords.map(record => String(record.courseId)));
    if (eligibility.eligible) {
    const schedule = await Schedule.findOne({ studentId, academicTermId: selectedTerm._id }).lean();
    const context = await loadBachelorAllowance({ student, term: selectedTerm, schedule });
    allowance = context.allowance;
    additionalOfferings = context.candidates
      .map((offering) => ({
        _id: offering._id,
        courseId: offering.courseId._id,
        courseCode: offering.courseId.courseCode,
        name: offering.courseId.name,
        ...extraHoursCourseRate(attemptedCourses.has(String(offering.courseId._id))),
        mandatory: context.mandatoryIds.has(String(offering.courseId._id)),
        courseType: offering.courseId.courseType,
        creditHours: offering.courseId.creditHours,
      }));
    }
  }

  return {
    allowance,
    studentId: student._id,
    eligible: eligibility.eligible === true,
    eligibilityReason: eligibility.reason,
    missingEnglishCourses: eligibility.missingEnglishCourses ?? [],
    missingOtherCourses: eligibility.missingOtherCourses ?? [],

    terms: terms.map((term) => ({
      _id: term._id,
      season: term.season,
      academicYear: term.academicYear,
    })),
    projectOfferings,
    additionalOfferings,
  };
}

export async function assignBachelorProject({
  studentId,
  termId,
  projectOfferingId,
  assignedSlotIds = [],
  additionalCourseOfferingIds = [],
  requestedByUserId,
  requestOptionalCourses = false,
  getCostPerHour,
}) {
  const { student, eligibility } =
    await loadStudentEligibility(studentId);

  if (eligibility.eligible !== true) {
    fail(
      409,
      "NOT_ELIGIBLE",
      "Student is not bachelor-project eligible.",
    );
  }

  if (requestOptionalCourses) {
    if (!requestedByUserId || String(student.assignedAdvisorId) !== String(requestedByUserId)) {
      fail(403, "ASSIGNED_ADVISOR_REQUIRED", "Ask the student’s assigned advisor to submit this request.");
    }
    if (!additionalCourseOfferingIds.length) {
      fail(400, "OPTIONAL_COURSES_REQUIRED", "Return to Bachelor Project and select at least one optional course.");
    }
  }

  const term = await AcademicTerm.findById(termId).lean();

  if (!term || !["WINTER", "SPRING"].includes(term.season)) {
    fail(400, "INVALID_TERM", "Choose a Winter or Spring term.");
  }

  // The Advisor selects only the Bachelor Project term.
  // The backend resolves the course and its offering.
  const projectCourse = await findBachelorProjectCourse();

  // Bachelor Project is initially added without an assigned slot.
  // The Advisor assigns its slot later through Assign Draft Course Slots.
  if (assignedSlotIds.length > 0) {
    fail(
      409,
      "SLOT_ASSIGNMENT_NOT_CONFIGURED",
      "Bachelor Project slot assignment is not configured.",
    );
  }

  const schedule = await Schedule.findOne({
    studentId,
    academicTermId: termId,
  });

  if (!schedule || schedule.scheduleType !== "ADVISING") {
    fail(
      409,
      "ADVISING_SCHEDULE_REQUIRED",
      "An advising schedule must exist for the selected term.",
    );
  }

  if (requestOptionalCourses && schedule.state !== "DRAFT") {
    fail(409, "DRAFT_NOT_EDITABLE", "Return to scheduling and select an editable draft. If this schedule was processed, reopen it before submitting.");
  }

  if (schedule.state === "PROCESSED") {
    fail(
      409,
      "SCHEDULE_PROCESSED",
      "Cannot edit a processed schedule.",
    );
  }

  const alreadyAssigned = await Schedule.exists({
    studentId,
    "courseAssignments.selectionType": "BACHELOR_PROJECT",
  });

  const currentProject = schedule.courseAssignments.find(
    assignment => assignment.selectionType === "BACHELOR_PROJECT",
  );

  if (alreadyAssigned && !(requestOptionalCourses && currentProject && String(alreadyAssigned._id) === String(schedule._id))) {
    fail(
      409,
      "PROJECT_ALREADY_ASSIGNED",
      "This student already has a bachelor-project assignment.",
    );
  }

  const preparedExtraHours = await prepareBachelorProjectExtraHours({
    student,
    term,
    additionalCourseOfferingIds,
    getCostPerHour,
  });

  if (preparedExtraHours && !requestedByUserId) {
    fail(
      400,
      "REQUESTER_REQUIRED",
      "The authenticated staff user ID is required for an extra-hours request.",
    );
  }

  // One shared Saturday Bachelor Project slot for this academic term.
  // Capacity: 80 students.
  // Room: B2.301.
  const bachelorSlot = {
    type: "LECTURE",
    groupNumber: 1,
    instructorIds: [],
    day: 6,
    startTime: "08:00",
    endTime: "10:00",
    room: "B2.301",
    maximumCapacity: 80,
    assignedStudentCount: 0,
  };

  // Keep the Bachelor Project assignment and the extra-hours
  // request together in one database transaction.
  const session = await mongoose.startSession();

  try {
    let result;

    await session.withTransaction(async () => {
      const context = await loadBachelorAllowance({ student, term, schedule, session });
      const selected = await CourseOffering.find({ _id: { $in: additionalCourseOfferingIds }, academicTermId: term._id, isPublished: true }).populate('courseId').session(session).lean();
      assertBachelorAllowance(context, selected, term.season);

      if (requestOptionalCourses) {
        const activeRequest = await ExtraHoursRequest.exists({
          studentId,
          academicTermId: termId,
          requestStatus: "SUBMITTED",
          coordinatorDecision: { $in: ["PENDING", "APPROVED"] },
          settlementStatus: { $nin: ["CANCELLED", "REFUNDED"] },
          "requestedCourses.courseId": { $in: preparedExtraHours.requestedCourses.map(course => course.courseId) },
        }).session(session);
        if (activeRequest) {
          fail(409, "COURSES_ALREADY_REQUESTED", "One or more courses are already in an active request. Open Extra-hours requests to check their status.");
        }

        if (currentProject) {
          const update = await Schedule.updateOne({
            _id: schedule._id,
            version: schedule.version,
            state: "DRAFT",
            courseAssignments: { $elemMatch: {
              selectionType: "BACHELOR_PROJECT",
              courseOfferingId: currentProject.courseOfferingId,
            } },
          }, { $inc: { version: 1 } }, { session });
          if (!update.matchedCount) {
            fail(409, "SCHEDULE_CHANGED", "The draft changed. Return to scheduling and review the selected courses again.");
          }
          const request = await createBachelorProjectExtraHoursRequest({
            studentId, termId, requestedByUserId, prepared: preparedExtraHours, session,
          });
          result = {
            scheduleId: schedule._id,
            termId,
            projectOfferingId: currentProject.courseOfferingId,
            selectionType: "BACHELOR_PROJECT",
            extraHoursRequestId: request._id,
            additionalCoursesStatus: "PENDING_COORDINATOR_APPROVAL",
          };
          return;
        }
      }

      // Find or create the Bachelor Project offering
      // for the selected Winter/Spring term.
      const offering = await CourseOffering.findOneAndUpdate(
        {
          courseId: projectCourse._id,
          academicTermId: term._id,
        },
        {
          $setOnInsert: {
            courseId: projectCourse._id,
            academicTermId: term._id,
            eligibleGroups: [],
            slots: [bachelorSlot],
          },
          $set: {
            isPublished: true,
          },
        },
        {
          upsert: true,
          new: true,
          runValidators: true,
          session,
        },
      );

      // Upgrade older Bachelor Project offerings that were
      // created before the Saturday slot existed.
      // Do not overwrite offerings that already have slots.
      if (offering.slots.length === 0) {
        offering.slots.push(bachelorSlot);
        await offering.save({ session });
      }

      // Preserve existing timetable validation.
      await assertSchedulableOffering(offering, session);

      const resolvedProjectOfferingId = offering._id;

      const updated = await Schedule.findOneAndUpdate(
        {
          _id: schedule._id,
          version: schedule.version,
          state: requestOptionalCourses ? "DRAFT" : { $ne: "PROCESSED" },
          courseAssignments: {
            $not: {
              $elemMatch: {
                selectionType: "BACHELOR_PROJECT",
              },
            },
          },
        },
        {
          $push: {
            courseAssignments: {
              courseOfferingId: resolvedProjectOfferingId,
              assignedSlotIds: [],
              selectionType: "BACHELOR_PROJECT",
              addedByExtraHoursRequestId: null,
            },
          },
          $inc: {
            version: 1,
          },
        },
        {
          new: true,
          runValidators: true,
          session,
        },
      );

      if (!updated) {
        fail(
          409,
          "SCHEDULE_CHANGED",
          "Schedule changed. Refresh and try again.",
        );
      }

      const extraHoursRequest =
        await createBachelorProjectExtraHoursRequest({
          studentId,
          termId,
          requestedByUserId,
          prepared: preparedExtraHours,
          session,
        });

      result = {
        scheduleId: updated._id,
        termId,
        projectOfferingId: resolvedProjectOfferingId,
        selectionType: "BACHELOR_PROJECT",
        extraHoursRequestId: extraHoursRequest?._id ?? null,
        additionalCoursesStatus: extraHoursRequest
          ? "PENDING_COORDINATOR_APPROVAL"
          : "NOT_REQUESTED",
      };
    });

    return result;
  } finally {
    await session.endSession();
  }
}
