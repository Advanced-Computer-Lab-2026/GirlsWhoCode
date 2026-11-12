
import { Student } from "../models/Student.js";
import { Course } from "../models/Course.js";
import { User } from "../models/User.js";
import { MandatoryCourseRemovalRequest } from "../models/MandatoryCourseRemovalRequest.js";

function escapeRegex(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export async function listMandatoryCourseRemovalRequests({
  page = 1,
  pageSize = 20,
  search = "",
  advisorId = "",
  status = "",
  submittedDate = "",
} = {}) {
  const query = {};
  const searchText = String(search).trim();

  if (searchText) {
    const regex = new RegExp(escapeRegex(searchText), "i");

    const [studentUsers, courses, advisors] =
      await Promise.all([
        User.find({
          gucEmail: regex,
        })
          .select("_id")
          .lean(),

        Course.find({
          courseCode: regex,
        })
          .select("_id")
          .lean(),

        User.find({
          $or: [
            { fullName: regex },
            { gucEmail: regex },
          ],
        })
          .select("_id")
          .lean(),
      ]);

    const students = await Student.find({
      $or: [
        { studentNumber: regex },
        {
          userId: {
            $in: studentUsers.map((user) => user._id),
          },
        },
      ],
    })
      .select("_id")
      .lean();

    query.$or = [
      {
        studentId: {
          $in: students.map((student) => student._id),
        },
      },
      {
        courseId: {
          $in: courses.map((course) => course._id),
        },
      },
      {
        requestedByUserId: {
          $in: advisors.map((advisor) => advisor._id),
        },
      },
    ];
  }

  if (advisorId) {
    query.requestedByUserId = advisorId;
  }

  if (status) {
    query.status = status;
  }

  if (submittedDate) {
    query.$expr = {
      $eq: [
        {
          $dateToString: {
            format: "%Y-%m-%d",
            date: "$submittedAt",
            timezone: "Africa/Cairo",
          },
        },
        submittedDate,
      ],
    };
  }

  const skip = (page - 1) * pageSize;

  const [total, requests] = await Promise.all([
    MandatoryCourseRemovalRequest.countDocuments(query),

    MandatoryCourseRemovalRequest.find(query)
      .sort({ submittedAt: -1, _id: -1 })
      .skip(skip)
      .limit(pageSize)
      .populate({
        path: "studentId",
        select: "studentNumber userId",
        populate: {
          path: "userId",
          select: "fullName gucEmail",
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

    studentEmail:
      request.studentId?.userId?.gucEmail ?? null,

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

export async function getMandatoryRemovalFilterOptions() {
  const [advisorIds, dates] = await Promise.all([
    MandatoryCourseRemovalRequest.distinct(
      "requestedByUserId"
    ),

    MandatoryCourseRemovalRequest.aggregate([
      {
        $match: {
          submittedAt: { $type: "date" },
        },
      },
      {
        $group: {
          _id: {
            $dateToString: {
              format: "%Y-%m-%d",
              date: "$submittedAt",
              timezone: "Africa/Cairo",
            },
          },
        },
      },
      { $sort: { _id: -1 } },
    ]),
  ]);

  const advisors = await User.find({
    _id: { $in: advisorIds },
  })
    .select("fullName")
    .sort({ fullName: 1 })
    .lean();

  return {
    advisorId: advisors.map((advisor) => ({
      value: String(advisor._id),
      label: advisor.fullName || "Unknown Advisor",
    })),

    status: [
      { value: "PENDING", label: "Pending" },
      { value: "APPROVED", label: "Approved" },
      { value: "REJECTED", label: "Rejected" },
    ],

    submittedDate: dates
      .filter((item) => item._id)
      .map((item) => ({
        value: item._id,
        label: item._id,
      })),
  };
}
