import mongoose from "mongoose";
import { Student } from "../models/Student.js";
import { Course } from "../models/Course.js";
import { CourseOffering } from "../models/CourseOffering.js";
import { AcademicTerm } from "../models/AcademicTerm.js";
import { Schedule } from "../models/Schedule.js";
import { bachelorProjectEligibility } from
  "./advising-directory/advisingAcademicRules.js";
import {
  validateBachelorProjectSelection,
} from "./bachelorProjectPolicy.js";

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

    additionalOfferings = offerings
      .filter((offering) => offering.courseId)
      .filter((offering) => {
        const result = validateBachelorProjectSelection({
          eligible: true,
          season: selectedTerm.season,
          additionalCourses: [offering.courseId],
        });
        return result.valid && !isProjectCourse(offering.courseId);
      })
      .map((offering) => ({
        _id: offering._id,
        courseCode: offering.courseId.courseCode,
        name: offering.courseId.name,
        courseType: offering.courseId.courseType,
        creditHours: offering.courseId.creditHours,
      }));
  }

  return {
    studentId: student._id,
    eligible: eligibility.eligible === true,
    eligibilityReason: eligibility.reason,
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
  assignedSlotIds,
  additionalCourseOfferingIds,
}) {
  if (additionalCourseOfferingIds.length > 0) {
    fail(
      409,
      "EXTRA_HOURS_WORKFLOW_REQUIRED",
      "Additional courses require the extra-hours approval and payment workflow, which is not connected yet.",
    );
  }

  const { eligibility } = await loadStudentEligibility(studentId);

  if (eligibility.eligible !== true) {
    fail(409, "NOT_ELIGIBLE", "Student is not bachelor-project eligible.");
  }

  const term = await AcademicTerm.findById(termId).lean();

  if (!term || !["WINTER", "SPRING"].includes(term.season)) {
    fail(400, "INVALID_TERM", "Choose a Winter or Spring term.");
  }

  const offering = await CourseOffering.findOne({
    _id: projectOfferingId,
    academicTermId: termId,
    isPublished: true,
  }).populate("courseId").lean();

  if (!offering || !offering.courseId || !isProjectCourse(offering.courseId)) {
    fail(
      400,
      "INVALID_PROJECT_OFFERING",
      "Choose a published bachelor-project offering for this term.",
    );
  }

  const validSlotIds = new Set(
    offering.slots.map((slot) => String(slot._id)),
  );

  if (
    new Set(assignedSlotIds).size !== assignedSlotIds.length ||
    assignedSlotIds.some((id) => !validSlotIds.has(id))
  ) {
    fail(400, "INVALID_SLOTS", "Invalid or duplicate project slots.");
  }

  // Do not assign slots without validating their capacity and timetable.
  if (assignedSlotIds.length > 0) {
    fail(
      409,
      "SLOT_ASSIGNMENT_NOT_CONFIGURED",
      "Project slot assignment needs the existing capacity and conflict service.",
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

  if (schedule.state === "PROCESSED") {
    fail(409, "SCHEDULE_PROCESSED", "Cannot edit a processed schedule.");
  }

  const alreadyAssigned = await Schedule.exists({
    studentId,
    "courseAssignments.selectionType": "BACHELOR_PROJECT",
  });

  if (alreadyAssigned) {
    fail(
      409,
      "PROJECT_ALREADY_ASSIGNED",
      "This student already has a bachelor-project assignment.",
    );
  }

  // Atomic update prevents duplicate project assignments in this schedule.
  const updated = await Schedule.findOneAndUpdate(
    {
      _id: schedule._id,
      version: schedule.version,
      state: { $ne: "PROCESSED" },
      courseAssignments: {
        $not: {
          $elemMatch: { selectionType: "BACHELOR_PROJECT" },
        },
      },
    },
    {
      $push: {
        courseAssignments: {
          courseOfferingId: new mongoose.Types.ObjectId(projectOfferingId),
          assignedSlotIds: [],
          selectionType: "BACHELOR_PROJECT",
        },
      },
      $inc: { version: 1 },
    },
    { new: true, runValidators: true },
  );

  if (!updated) {
    fail(
      409,
      "SCHEDULE_CHANGED",
      "Schedule changed. Refresh and try again.",
    );
  }

  return {
    scheduleId: updated._id,
    termId,
    projectOfferingId,
    selectionType: "BACHELOR_PROJECT",
    additionalCoursesStatus: "NOT_REQUESTED",
  };
}