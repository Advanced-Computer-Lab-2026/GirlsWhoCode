import { notifyCoordinatorAction } from './workflowNotificationService.js';
import mongoose from "mongoose";

import { Student } from "../models/Student.js";
import { Schedule } from "../models/Schedule.js";
import { CourseOffering } from "../models/CourseOffering.js";
import { MandatoryCourseRemovalRequest } from "../models/MandatoryCourseRemovalRequest.js";

import { getRequiredMandatoryCourses } from "./advisingMandatoryCourseSelectionService.js";
import { evaluateMandatoryRemovalEligibility } from "./mandatoryCourseRemovalEligibilityService.js";

function fail(status, code, message) {
  throw Object.assign(new Error(message), {
    status,
    code,
  });
}

export async function submitMandatoryRemoval({
  studentId,
  termId,
  courseId,
  reasonCode,
  reason,
  actor,
  userId,
}) {
  if (actor !== "advisor") {
    fail(403, "ADVISOR_REQUIRED", "Only Advisors may submit removal requests.");
  }

  const student = await Student.findById(studentId)
    .select(
      "_id studentType assignedAdvisorId courseRecords completedHours"
    )
    .lean();

  if (!student || student.studentType !== "ADVISING") {
    fail(404, "STUDENT_NOT_FOUND", "Advising student not found.");
  }

  if (String(student.assignedAdvisorId) !== String(userId)) {
    fail(
      403,
      "ASSIGNED_ADVISOR_REQUIRED",
      "Only the assigned Advisor may request removal."
    );
  }

  const mandatory = await getRequiredMandatoryCourses({
    student,
    termId,
  });

  if (!mandatory.some((course) => course.courseId === courseId)) {
    fail(
      409,
      "NOT_MANDATORY",
      "The selected course is not currently mandatory."
    );
  }

  const existing = await MandatoryCourseRemovalRequest.findOne({
    studentId,
    academicTermId: termId,
    courseId,
    status: "PENDING",
  }).lean();

  if (existing) {
    fail(
      409,
      "REQUEST_ALREADY_PENDING",
      "A removal request for this course is already pending."
    );
  }

  const schedule = await Schedule.findOne({
    studentId,
    academicTermId: termId,
    scheduleType: "ADVISING",
  }).lean();

  const offerings = schedule
    ? await CourseOffering.find({
        _id: {
          $in: schedule.courseAssignments.map(
            (assignment) => assignment.courseOfferingId
          ),
        },
      })
        .select("courseId")
        .lean()
    : [];

  const eligibility = evaluateMandatoryRemovalEligibility({
    student,
    courseId,
    reasonCode,
    selectedCourseIds: offerings.map((offering) => offering.courseId),
    restrictedPairs: null,
  });

  if (!eligibility.eligible) {
    fail(409, "REMOVAL_NOT_ELIGIBLE", eligibility.message);
  }

  try {
    return await mongoose.connection.transaction(async (session) => {
      const [request] = await MandatoryCourseRemovalRequest.create([{
        studentId,
        academicTermId: termId,
        courseId,
        requestedByUserId: userId,
        reasonCode,
        reason: reason.trim(),
        status: "PENDING",
      }], { session });
      await notifyCoordinatorAction({ type: 'MANDATORY_COURSE_REMOVAL_SUBMITTED',
        message: 'A mandatory-course removal request requires your review.', entityType: 'MandatoryCourseRemovalRequest',
        entityId: request._id, eventKey: `mandatory-removal:${request._id}:submitted`, session });

      return {
        id: String(request._id),
        status: request.status,
        reasonCode: request.reasonCode,
        submittedAt: request.submittedAt,
      };
    });
  } catch (error) {
    if (error.code === 11000) {
      fail(
        409,
        "REQUEST_ALREADY_PENDING",
        "A removal request for this course is already pending."
      );
    }

    throw error;
  }
}
