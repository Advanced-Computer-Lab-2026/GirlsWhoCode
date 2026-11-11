
import mongoose from "mongoose";

import { Student } from "../models/Student.js";
import { User } from "../models/User.js";
import { createInAppNotification } from "./studentFeatureService.js";

export const assignAdvisorToStudent = async (
  studentGucEmail,
  advisorGucEmail,
  action,
) => {
  const normalizedStudentEmail = studentGucEmail.trim().toLowerCase();
  const normalizedAdvisorEmail = advisorGucEmail.trim().toLowerCase();

  const studentUser = await User.findOne({
    normalizedEmail: normalizedStudentEmail,
    role: "STUDENT",
  }).select("_id fullName gucEmail");

  if (!studentUser) {
    return { error: "STUDENT_NOT_FOUND" };
  }

  const student = await Student.findOne({
    userId: studentUser._id,
    studentType: "ADVISING",
  });

  if (!student) {
    return { error: "NOT_ADVISING_STUDENT" };
  }

  const advisor = await User.findOne({
    normalizedEmail: normalizedAdvisorEmail,
    role: "ADVISOR",
    accountStatus: "ACTIVE",
    "advisorMembership.isActive": true,
  }).select("_id fullName gucEmail");

  if (!advisor) {
    return { error: "ADVISOR_NOT_AVAILABLE" };
  }

  if (action === "assign" && student.assignedAdvisorId) {
    return { error: "STUDENT_ALREADY_HAS_ADVISOR" };
  }

  if (action === "reassign" && !student.assignedAdvisorId) {
    return { error: "STUDENT_HAS_NO_ADVISOR" };
  }

  if (
    action === "reassign" &&
    student.assignedAdvisorId.equals(advisor._id)
  ) {
    return { error: "ADVISOR_ALREADY_ASSIGNED" };
  }

  const now = new Date();
  // Stable across transaction retries; a later successful reassignment is a new event.
  // Repeated requests are rejected by the existing assignment checks/CAS filter.
  const assignmentEventId = new mongoose.Types.ObjectId();
  const session = await mongoose.startSession();

  try {
    let updatedStudent;

    await session.withTransaction(async () => {
      const filter = {
        _id: student._id,
        assignedAdvisorId: student.assignedAdvisorId ?? null,
      };

      if (action === "reassign") {
        const closeResult = await Student.updateOne(
          {
            ...filter,
            advisorHistory: {
              $elemMatch: {
                advisorId: student.assignedAdvisorId,
                unassignedAt: null,
              },
            },
          },
          {
            $set: {
              "advisorHistory.$[current].unassignedAt": now,
            },
          },
          {
            arrayFilters: [
              {
                "current.advisorId": student.assignedAdvisorId,
                "current.unassignedAt": null,
              },
            ],
            session,
          },
        );

        if (closeResult.matchedCount !== 1) {
          throw new Error("ADVISOR_ASSIGNMENT_CONFLICT");
        }
      }

      updatedStudent = await Student.findOneAndUpdate(
        filter,
        {
          $set: {
            assignedAdvisorId: advisor._id,
          },
          $push: {
            advisorHistory: {
              advisorId: advisor._id,
              assignedAt: now,
              unassignedAt: null,
            },
          },
        },
        {
          new: true,
          runValidators: true,
          session,
        },
      );

      if (!updatedStudent) {
        throw new Error("ADVISOR_ASSIGNMENT_CONFLICT");
      }

      await createInAppNotification({
        recipientUserId: advisor._id,
        type: "ADVISING_STUDENT_ASSIGNED",
        message: `You have been assigned advising student ${studentUser.fullName} (${student.studentNumber}).`,
        relatedEntityType: "Student",
        relatedEntityId: student._id,
        dedupeKey: `advisor-assignment:${assignmentEventId}`,
        session,
      });
    });

    await updatedStudent.populate({
      path: "advisorHistory.advisorId",
      select: "fullName gucEmail",
    });

    return {
      student: updatedStudent,
      studentUser,
      advisor,
    };
  } catch (error) {
    if (
      error.code === 112 ||
      error.hasErrorLabel?.("TransientTransactionError")
    ) {
      throw new Error("ADVISOR_ASSIGNMENT_CONFLICT");
    }

    throw error;
  } finally {
    await session.endSession();
  }
};
