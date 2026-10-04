import mongoose from "mongoose";

import { Student } from "../models/Student.js";
import { User } from "../models/User.js";

export const assignAdvisorToStudent = async (
  studentGucEmail,
  advisorGucEmail,
) => {
  const normalizedStudentEmail = studentGucEmail.trim().toLowerCase();
  const normalizedAdvisorEmail = advisorGucEmail.trim().toLowerCase();

  const studentUser = await User.findOne({
    normalizedEmail: normalizedStudentEmail,
    role: "STUDENT",
  }).select("_id fullName gucEmail");

  if (!studentUser) {
    return {
      error: "STUDENT_NOT_FOUND",
    };
  }

  const student = await Student.findOne({
    userId: studentUser._id,
    studentType: "ADVISING",
  });

  if (!student) {
    return {
      error: "NOT_ADVISING_STUDENT",
    };
  }

  const advisor = await User.findOne({
    normalizedEmail: normalizedAdvisorEmail,
    role: "ADVISOR",
    accountStatus: "ACTIVE",
    "advisorMembership.isActive": true,
  }).select("_id fullName gucEmail");

  if (!advisor) {
    return {
      error: "ADVISOR_NOT_AVAILABLE",
    };
  }

  if (
    student.assignedAdvisorId &&
    student.assignedAdvisorId.equals(advisor._id)
  ) {
    return {
      error: "ADVISOR_ALREADY_ASSIGNED",
    };
  }

  const now = new Date();

  const session = await mongoose.startSession();

  try {
    let updatedStudent;

    await session.withTransaction(async () => {
      if (student.assignedAdvisorId) {
        await Student.updateOne(
          {
            _id: student._id,
            assignedAdvisorId: student.assignedAdvisorId,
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
      }

      updatedStudent = await Student.findOneAndUpdate(
        {
          _id: student._id,
          assignedAdvisorId: student.assignedAdvisorId,
        },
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
  } finally {
    await session.endSession();
  }
};