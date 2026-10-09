import { assignAdvisorToStudent } from "../services/advisingStudentService.js";

export const assignAdvisor = async (req, res, next) => {
  try {
    const {
  studentGucEmail,
  advisorGucEmail,
  action,
} = req.validated.body;

    const result = await assignAdvisorToStudent(
  studentGucEmail,
  advisorGucEmail,
  action,
);

if (result.error === "STUDENT_ALREADY_HAS_ADVISOR") {
  return res.status(409).json({
    error: {
      code: "STUDENT_ALREADY_HAS_ADVISOR",
      message:
        "This student already has an advisor. Use Reassign Advisor instead.",
    },
  });
}

if (result.error === "STUDENT_HAS_NO_ADVISOR") {
  return res.status(409).json({
    error: {
      code: "STUDENT_HAS_NO_ADVISOR",
      message:
        "This student has no assigned advisor. Use Assign Advisor instead.",
    },
  });
}
    if (result.error === "STUDENT_NOT_FOUND") {
      return res.status(404).json({
        error: {
          code: "STUDENT_NOT_FOUND",
          message: "No student was found with this GUC email.",
        },
      });
    }

    if (result.error === "NOT_ADVISING_STUDENT") {
      return res.status(400).json({
        error: {
          code: "NOT_ADVISING_STUDENT",
          message: "This student is not an advising student.",
        },
      });
    }

    if (result.error === "ADVISOR_NOT_AVAILABLE") {
      return res.status(404).json({
        error: {
          code: "ADVISOR_NOT_AVAILABLE",
          message: "No active advisor was found with this GUC email.",
        },
      });
    }

    if (result.error === "ADVISOR_ALREADY_ASSIGNED") {
      return res.status(409).json({
        error: {
          code: "ADVISOR_ALREADY_ASSIGNED",
          message: "This advisor is already assigned to the student.",
        },
      });
    }

    // SUCCESS RESPONSE — put the new code here
    return res.status(200).json({
      data: {
        student: {
          gucEmail: result.studentUser.gucEmail,
          fullName: result.studentUser.fullName,
        },

        advisor: {
          gucEmail: result.advisor.gucEmail,
          fullName: result.advisor.fullName,
        },

        advisorHistory: result.student.advisorHistory.map((entry) => ({
          advisor: {
            fullName: entry.advisorId.fullName,
            gucEmail: entry.advisorId.gucEmail,
          },
          assignedAt: entry.assignedAt,
          unassignedAt: entry.unassignedAt,
        })),
      },
    });
  } catch (error) {
    if (error.message === "ADVISOR_ASSIGNMENT_CONFLICT") {
      return res.status(409).json({
        error: {
          code: "ADVISOR_ASSIGNMENT_CONFLICT",
          message:
            "The student's advisor assignment changed. Please try again.",
        },
      });
    }

    next(error);
  }
};