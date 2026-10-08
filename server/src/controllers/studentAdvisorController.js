import { findAssignedAdvisorForStudent } from '../services/studentAdvisorService.js';

export const getMyAssignedAdvisor = async (req, res, next) => {
  try {
    const student = await findAssignedAdvisorForStudent(req.user.id);

    if (!student) {
      return res.status(404).json({
        error: {
          code: 'ADVISING_STUDENT_NOT_FOUND',
          message: 'Advising student record was not found.',
        },
      });
    }

    if (!student.assignedAdvisorId) {
      return res.status(200).json({
        data: {
          advisor: null,
        },
      });
    }

    return res.status(200).json({
      data: {
        advisor: {
          fullName: student.assignedAdvisorId.fullName,
          gucEmail: student.assignedAdvisorId.gucEmail,
        },
      },
    });
  } catch (error) {
    next(error);
  }
};