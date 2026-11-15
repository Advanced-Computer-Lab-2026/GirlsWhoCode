import mongoose from 'mongoose';
import { AcademicTerm } from "../models/AcademicTerm.js";
import { Schedule } from "../models/Schedule.js";
import { Student } from "../models/Student.js";

function failure(status, code, message) {
  const error = new Error(message);
  error.status = status;
  error.code = code;
  return error;
}

// Requirement 62: preferences do not constrain or block draft creation.
// The existing scheduling-preferences GET supplies the display independently.
export async function createAdvisingDraft({ studentId, termId }) {
  const [student, term] = await Promise.all([
    Student.findById(studentId).select("_id studentType").lean(),
    AcademicTerm.findById(termId).select("_id").lean(),
  ]);

  if (!student) {
    throw failure(
      404,
      "STUDENT_NOT_FOUND",
      "Student not found."
    );
  }

  if (student.studentType !== "ADVISING") {
    throw failure(
      409,
      "NOT_ADVISING_STUDENT",
      "Only advising students can have advising drafts."
    );
  }

  if (!term) {
    throw failure(
      404,
      "TERM_NOT_FOUND",
      "Academic term not found."
    );
  }

  // Check whether a schedule already exists.
  const existing = await Schedule.findOne({
    studentId,
    academicTermId: termId,
  })
    .select("_id")
    .lean();

  if (existing) {
    throw failure(
      409,
      "SCHEDULE_ALREADY_EXISTS",
      "A schedule already exists for this student and term. Open the existing schedule instead."
    );
  }

  try {
    const session = await mongoose.startSession();
    try {
      return await session.withTransaction(async () => {
        const [schedule] = await Schedule.create([{
          studentId,
          academicTermId: termId,
          scheduleType: "ADVISING",
          state: "DRAFT",
          standardTemplateId: null,
          courseAssignments: [],
        }], { session });
        const update = await Student.updateOne(
          { _id: studentId, studentType: "ADVISING" },
          { $set: {
            workflowStatus: "draft",
            blockingStep: "ADVISOR_REVIEW_REQUIRED",
            workflowLastUpdatedAt: new Date(),
          } },
          { session },
        );
        if (update.matchedCount !== 1) {
          throw failure(409, "STUDENT_CHANGED", "The advising student is no longer available.");
        }

        return {
          id: String(schedule._id),
          studentId: String(schedule.studentId),
          termId: String(schedule.academicTermId),
          scheduleType: schedule.scheduleType,
          state: schedule.state,
          version: schedule.version,
          courses: [],
        };
      });
    } finally {
      await session.endSession();
    }
  } catch (error) {
    if (error.code === 11000) {
      throw failure(
        409,
        "SCHEDULE_ALREADY_EXISTS",
        "A schedule already exists for this student and term. Open the existing schedule instead."
      );
    }

    throw error;
  }
}
