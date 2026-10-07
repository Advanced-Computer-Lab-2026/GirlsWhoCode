import { Student } from '../models/Student.js';

export const findAssignedAdvisorForStudent = async (userId) => {
  return Student.findOne({
    userId,
    studentType: 'ADVISING',
  }).populate({
    path: 'assignedAdvisorId',
    select: 'fullName gucEmail',
  });
};