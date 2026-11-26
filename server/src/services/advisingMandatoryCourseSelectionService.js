import mongoose from "mongoose";

import { Student } from "../models/Student.js";
import { Schedule } from "../models/Schedule.js";
import { Course } from "../models/Course.js";
import { CourseOffering } from "../models/CourseOffering.js";
import { MandatoryCourseRemovalRequest } from "../models/MandatoryCourseRemovalRequest.js";
import { ExtraHoursRequest } from "../models/ExtraHoursRequest.js";

import { toMandatoryCandidates } from "./studentFeaturePolicy.js";
import { calculateAdvisingCreditHours } from "./advisingCreditHoursPolicy.js";
import { selectExtraHoursAuthorization } from "./advisingExtraHoursAuthorizationPolicy.js";

function fail(status, code, message) {
  throw Object.assign(new Error(message), {
    status,
    code,
  });
}

export async function getRequiredMandatoryCourses({
  student,
  termId,
  session = null,
}) {
  const failedIds = [
    ...new Set(
      student.courseRecords
        .filter((record) =>
          ["failed", "unattended"].includes(record.status)
        )
        .map((record) => String(record.courseId))
    ),
  ];

  const courses = await Course.find({
    _id: { $in: failedIds },
  })
    .select("_id courseCode name creditHours")
    .session(session)
    .lean();

  const approvedRemovals =
    await MandatoryCourseRemovalRequest.find({
      studentId: student._id,
      academicTermId: termId,
      status: "APPROVED",
    })
      .select("courseId")
      .session(session)
      .lean();

  return toMandatoryCandidates(
    student.courseRecords,
    new Map(
      courses.map((course) => [
        String(course._id),
        course,
      ])
    ),
    approvedRemovals.map((request) => request.courseId)
  );
}

export async function selectMandatoryCourse({
  studentId,
  termId,
  offeringId,
  actor,
  userId,
}) {
  const session = await mongoose.startSession();

  try {
    let result;

    await session.withTransaction(async () => {
      const student = await Student.findById(studentId)
        .select(
          "_id studentType assignedAdvisorId currentSemester gpa courseRecords"
        )
        .session(session)
        .lean();

      if (!student || student.studentType !== "ADVISING") {
        fail(
          404,
          "STUDENT_NOT_FOUND",
          "Advising student not found."
        );
      }

      if (!["advisor", "coordinator"].includes(actor)) {
        fail(
          403,
          "FORBIDDEN",
          "Staff access required."
        );
      }

      if (
        actor === "advisor" &&
        String(student.assignedAdvisorId) !== String(userId)
      ) {
        fail(
          403,
          "ASSIGNED_ADVISOR_REQUIRED",
          "You are not assigned to this student."
        );
      }

      const schedule = await Schedule.findOne({
        studentId,
        academicTermId: termId,
        scheduleType: "ADVISING",
      })
        .session(session)
        .lean();

      if (!schedule || schedule.state !== "DRAFT") {
        fail(
          409,
          "ADVISING_DRAFT_REQUIRED",
          "Create an editable advising draft first."
        );
      }

      const offering = await CourseOffering.findOne({
        _id: offeringId,
        academicTermId: termId,
        isPublished: true,
      })
        .populate({
          path: "courseId",
          select: "_id courseCode name creditHours",
        })
        .session(session)
        .lean();

      if (!offering?.courseId) {
        fail(
          409,
          "OFFERING_NOT_AVAILABLE",
          "The selected course offering is not published for this term."
        );
      }

      const mandatory = await getRequiredMandatoryCourses({
        student,
        termId,
        session,
      });

      const courseId = String(offering.courseId._id);

      if (!mandatory.some((course) => course.courseId === courseId)) {
        fail(
          409,
          "NOT_MANDATORY",
          "This course is not currently mandatory."
        );
      }

      const existingIds = schedule.courseAssignments.map(
        (assignment) => assignment.courseOfferingId
      );

      const existingOfferings = await CourseOffering.find({
        _id: { $in: existingIds },
      })
        .populate({
          path: "courseId",
          select: "_id creditHours",
        })
        .session(session)
        .lean();

      if (
        existingOfferings.some(
          (item) => String(item.courseId?._id) === courseId
        )
      ) {
        fail(
          409,
          "COURSE_ALREADY_SELECTED",
          "This course is already selected."
        );
      }

      const existingHours = existingOfferings.map(
        (item) => item.courseId?.creditHours
      );

      if (
        existingOfferings.length !== existingIds.length ||
        existingHours.some((hours) => !Number.isFinite(hours))
      ) {
        fail(
          409,
          "INVALID_DRAFT_REFERENCE",
          "The draft contains invalid course references."
        );
      }

      const summary = calculateAdvisingCreditHours({
        semester: student.currentSemester,
        gpa: student.gpa,
        creditHours: [
          ...existingHours,
          offering.courseId.creditHours,
        ],
      });

      let extraHoursRequestId = null;

      if (summary.selectedHours > summary.allowedHours) {
        const approvedRequests = await ExtraHoursRequest.find({
          studentId,
          academicTermId: termId,
          requestStatus: "SUBMITTED",
          coordinatorDecision: "APPROVED",
          settlementStatus: {
            $in: [
              "PAID",
              "DEFERRED_TO_NEXT_INSTALLMENT",
            ],
          },
        })
          .select(
            "_id requestedHours requestedCourses requestStatus coordinatorDecision settlementStatus"
          )
          .session(session)
          .lean();

        const authorization = selectExtraHoursAuthorization({
          requests: approvedRequests,
          courseId,
          courseCreditHours: offering.courseId.creditHours,
          selectedHours: summary.selectedHours,
          standardAllowedHours: summary.allowedHours,
          alreadyUsedRequestIds: schedule.courseAssignments
            .map((item) => item.addedByExtraHoursRequestId)
            .filter(Boolean),
        });

        if (!authorization) {
          fail(
            409,
            "CREDIT_HOUR_LIMIT",
            "Credit-hour limit exceeded. Applicable approved extra hours are required."
          );
        }

        extraHoursRequestId = authorization.requestId;
      }

      const update = await Schedule.updateOne(
        {
          _id: schedule._id,
          state: "DRAFT",
          scheduleType: "ADVISING",
          updatedAt: schedule.updatedAt,
          courseAssignments: schedule.courseAssignments,
        },
        {
          $push: {
            courseAssignments: {
              courseOfferingId: offeringId,
              assignedSlotIds: [],
              selectionType: "MANDATORY",
              addedByExtraHoursRequestId: extraHoursRequestId,
            },
          },
        },
        {
          session,
          runValidators: true,
        }
      );

      if (update.modifiedCount !== 1) {
        fail(
          409,
          "SCHEDULE_CHANGED",
          "The draft changed. Refresh and try again."
        );
      }

      result = {
        scheduleId: String(schedule._id),
        courseId,
        offeringId,
        selectionType: "MANDATORY",
        creditHours: summary,
      };
    });

    return result;
  } finally {
    await session.endSession();
  }
}