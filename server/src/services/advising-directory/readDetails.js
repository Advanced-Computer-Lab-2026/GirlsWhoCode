
import { Student } from '../../models/Student.js';
import { Course } from '../../models/Course.js';
import { User } from '../../models/User.js';

import {
  creditHourAllowance,
  bachelorProjectEligibility,
} from './advisingAcademicRules.js';

import { directoryStudent } from './response.js';

import {
  directoryReasons,
  directoryStatuses,
} from '../../validation/advisingDirectorySchemas.js';

export async function readAdvisingStudent(studentId) {
  const student = await Student.findOne({
    _id: studentId,
    studentType: 'ADVISING',
  })
    .select(
      '_id studentNumber userId assignedAdvisorId major ' +
      'enrollmentStatus advisingReason workflowStatus ' +
      'blockingStep workflowLastUpdatedAt faculty ' +
      'currentSemester academicStanding gpa ' +
      'completedHours courseRecords'
    )
    .populate({
      path: 'userId',
      select: '_id fullName gucEmail accountStatus',
    })
    .lean();

  if (!student) return null;

  const advisor = student.assignedAdvisorId
    ? await User.findById(student.assignedAdvisorId)
        .select('_id fullName')
        .lean()
    : null;

  const courses = await Course.find({})
    .select(
      '_id courseCode curriculumPlacements isEnglishRequirement'
    )
    .lean();

  return {
    creditHourAllowance: creditHourAllowance(
      student.currentSemester,
      student.gpa
    ),

    bachelorProjectEligibility:
      bachelorProjectEligibility(student, courses),

    ...directoryStudent({
      ...student,
      studentUser: student.userId,
      advisor,
    }),

    faculty: student.faculty,
    currentSemester: student.currentSemester,
    academicStanding: student.academicStanding,
    gpa: student.gpa,
    completedHours: student.completedHours,
  };
}



export async function readDirectoryOptions() {
        const scope = { studentType: 'ADVISING' };
        const [majors, assigned] = await Promise.all([
            Student.distinct('major', scope), Student.distinct('assignedAdvisorId', scope),
        ]);
        const users = await User.find({ $or: [{ role: 'ADVISOR', accountStatus: 'ACTIVE', 'advisorMembership.isActive': true }, { _id: { $in: assigned.filter(Boolean) } }] })
            .select('_id fullName accountStatus advisorMembership').sort({ fullName: 1, _id: 1 }).lean();
        const advisors = users.map((user) => ({ value: String(user._id), label: user.fullName, accountStatus: user.accountStatus.toLowerCase(), advisorMembershipActive: user.advisorMembership?.isActive === true }));
        for (const id of assigned.filter(Boolean)) {
            if (!advisors.some((advisor) => advisor.value === String(id))) advisors.push({ value: String(id), label: 'Advisor information unavailable', accountStatus: null, advisorMembershipActive: false });
        }
        advisors.sort((a, b) => a.label.localeCompare(b.label, undefined, { numeric: true }));
        const options = (values) => values.map((value) => ({ value: value.toLowerCase(), label: value.toLowerCase().replaceAll('_', ' ') }));
        const pendingRequestTypes = [
            { value: 'any', label: 'Any pending request' },
            { value: 'slot_change', label: 'Slot change' },
            { value: 'extra_hours', label: 'Extra hours' },
            { value: 'mandatory_course_removal', label: 'Mandatory course removal' },
            { value: 'exit_exam', label: 'Exit exam' },
        ];
        return { advisors, majors: majors.sort().map((value) => ({ value, label: value })), advisingReasons: options(directoryReasons), scheduleStatuses: options(directoryStatuses), pendingRequestTypes };
}
