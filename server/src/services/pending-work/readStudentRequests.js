
import { SwapRequest } from "../../models/SwapRequest.js";
import { SlotChangeRequest } from "../../models/SlotChangeRequest.js";
import { MandatoryCourseRemovalRequest } from "../../models/MandatoryCourseRemovalRequest.js";
import { ExitExamRequest } from "../../models/ExitExamRequest.js";
import { getRequestState } from "./requestState.js";

export async function readStudentRequests(studentIds) {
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
  ];

  for (const group of requestGroups) {
    for (const request of group.records) {
      const studentId = String(request[group.studentField]);
      const state = getRequestState(group.type, request.status);

      if (!state) {
        continue;
      }

      requestsByStudent.get(studentId)?.push({
        id: String(request._id),
        ...state,
        submittedAt: request.submittedAt?.toISOString() ?? null,
      });
    }
  }

  return requestsByStudent;
}
