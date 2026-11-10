

import { MandatoryCourseRemovalRequest } from "../models/MandatoryCourseRemovalRequest.js";

// Requirement 65: Coordinator views mandatory-course removal requests.
export async function listMandatoryCourseRemovalRequests({
  page = 1,
  pageSize = 20,
} = {}) {
  const skip = (page - 1) * pageSize;

  const [total, requests] = await Promise.all([
    MandatoryCourseRemovalRequest.countDocuments({}),

    MandatoryCourseRemovalRequest.find({})
      .sort({ submittedAt: -1, _id: -1 })
      .skip(skip)
      .limit(pageSize)
      .populate({
        path: "studentId",
        select: "studentNumber userId",
        populate: {
          path: "userId",
          select: "fullName",
        },
      })
      .populate({
        path: "courseId",
        select: "courseCode name",
      })
      .populate({
        path: "requestedByUserId",
        select: "fullName gucEmail",
      })
      .lean(),
  ]);

  const data = requests.map((request) => ({
    id: String(request._id),

    studentNumber:
      request.studentId?.studentNumber ?? null,

    studentName:
      request.studentId?.userId?.fullName ?? null,

    courseCode:
      request.courseId?.courseCode ?? null,

    courseName:
      request.courseId?.name ?? null,

    requestedBy:
      request.requestedByUserId?.fullName ?? null,

    requestedByEmail:
      request.requestedByUserId?.gucEmail ?? null,

    reason: request.reason ?? null,
    reasonCode: request.reasonCode ?? null,
    status: request.status,
    submittedAt: request.submittedAt,

    responseNote: request.responseNote ?? null,
    respondedAt: request.respondedAt ?? null,
  }));

  return {
    data,
    meta: {
      page,
      pageSize,
      total,
      totalPages: Math.ceil(total / pageSize),
    },
  };
}
