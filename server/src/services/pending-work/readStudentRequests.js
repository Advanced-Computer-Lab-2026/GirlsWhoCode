import { Course } from '../../models/Course.js';
import { CourseOffering } from '../../models/CourseOffering.js';

import { SwapRequest } from "../../models/SwapRequest.js";
import { SlotChangeRequest } from "../../models/SlotChangeRequest.js";
import { MandatoryCourseRemovalRequest } from "../../models/MandatoryCourseRemovalRequest.js";
import { ExitExamRequest } from "../../models/ExitExamRequest.js";
import { getRequestState } from "./requestState.js";
import { ExtraHoursRequest } from "../../models/ExtraHoursRequest.js";

export async function readStudentRequests(studentIds, { includeHistory = false } = {}) {
  const requestsByStudent = new Map(
    studentIds.map((id) => [String(id), []]),
  );

  if (studentIds.length === 0) {
    return requestsByStudent;
  }

  const [
    swapRequests,
    slotChangeRequests,
    removalRequests,
    exitExamRequests,
    extraHoursRequests,
    ] = await Promise.all([
    SwapRequest.find({
      requesterStudentId: { $in: studentIds },
    }).lean(),

    SlotChangeRequest.find({
      studentId: { $in: studentIds },
    }).lean(),

    MandatoryCourseRemovalRequest.find({
      studentId: { $in: studentIds },
    }).lean(),

    ExitExamRequest.find({
      studentId: { $in: studentIds },
    }).lean(),

    ExtraHoursRequest.find({
    studentId: { $in: studentIds },
    ...(!includeHistory && { requestStatus: "SUBMITTED", coordinatorDecision: "PENDING" }),
    }).lean(),
  ]);

  const requestGroups = [
    {
      type: "group_swap",
      records: swapRequests,
      studentField: "requesterStudentId",
    },
    {
      type: "slot_change",
      records: slotChangeRequests,
      studentField: "studentId",
    },
    {
      type: "mandatory_course_removal",
      records: removalRequests,
      studentField: "studentId",
    },
    {
      type: "exit_exam",
      records: exitExamRequests,
      studentField: "studentId",
    },
    {
    type: "extra_hours",
    records: extraHoursRequests,
    studentField: "studentId",
    },
  ];

  const courseById = new Map();
  const courseByOffering = new Map();
  if (includeHistory) {
    const offeringIds = slotChangeRequests.map(request => request.courseOfferingId).filter(Boolean);
    const offerings = await CourseOffering.find({ _id: { $in: offeringIds } }).select('courseId').lean();
    const courseIds = [...removalRequests, ...exitExamRequests, ...offerings].map(record => record.courseId).filter(Boolean);
    const courses = await Course.find({ _id: { $in: courseIds } }).select('courseCode name').lean();
    for (const course of courses) courseById.set(String(course._id), course);
    for (const offering of offerings) {
      courseByOffering.set(String(offering._id), courseById.get(String(offering.courseId)));
    }
  }

  for (const group of requestGroups) {
    for (const request of group.records) {
      const studentId = String(request[group.studentField]);
      const state =
        group.type === "extra_hours"
            ? {
                requestType: "extra_hours",
                status: request.requestStatus === 'WITHDRAWN' ? 'WITHDRAWN' : request.coordinatorDecision,
                isPending: !includeHistory || (request.requestStatus === 'SUBMITTED' && request.coordinatorDecision === 'PENDING'),
            }
            : getRequestState(group.type, request.status);
      if (!state) {
        continue;
      }

      const course = courseById.get(String(request.courseId)) ?? courseByOffering.get(String(request.courseOfferingId));
      requestsByStudent.get(studentId)?.push({
        id: String(request._id),
        ...state,
        submittedAt: request.submittedAt?.toISOString() ?? null,
        ...(includeHistory && {
          courseCode: course?.courseCode ?? null,
          courseName: course?.name ?? null,
          requestedHours: request.requestedHours ?? null,
          reason: request.reason ?? request.preferenceNote ?? null,
          responseNote: request.responseNote ?? null,
          paymentChoice: request.paymentChoice ?? null,
          settlementStatus: request.settlementStatus ?? null,
        }),
      });
    }
  }

  return requestsByStudent;
}
