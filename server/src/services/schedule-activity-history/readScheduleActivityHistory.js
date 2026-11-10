
import mongoose from "mongoose";
import { Student } from "../../models/Student.js";
import { ScheduleActivityHistory } from "../../models/ScheduleActivityHistory.js";

export async function readScheduleActivityHistory({
  studentId,
  page = 1,
  pageSize = 20,
  action,
  dateFrom,
  dateTo,
  search,
} = {}) {
  // Student-specific requests must reference an ADVISING student.
  if (studentId) {
    const exists = await Student.exists({
      _id: new mongoose.Types.ObjectId(studentId),
      studentType: "ADVISING",
    });

    if (!exists) {
      const error = new Error("Advising student not found.");
      error.status = 404;
      error.statusCode = 404;
      error.code = "ADVISING_STUDENT_NOT_FOUND";
      throw error;
    }
  }

  const match = {};

  if (studentId) {
    match.studentId = new mongoose.Types.ObjectId(studentId);
  }

  if (action) {
    match.action = action;
  }

  // Calendar-day comparison in Cairo includes the entire end date, including DST days.
  if (dateFrom || dateTo) {
    const day = { $dateToString: { date: "$occurredAt", format: "%Y-%m-%d", timezone: "Africa/Cairo" } };
    match.$expr = { $and: [
      ...(dateFrom ? [{ $gte: [day, dateFrom] }] : []),
      ...(dateTo ? [{ $lte: [day, dateTo] }] : []),
    ] };
  }
  // Treat user input as literal text, never as executable regex syntax.
  const escapedSearch = search?.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const searchStages = escapedSearch ? [{ $match: { $or:
    ["student.studentNumber", "staffName", "staffEmail"].map(field => ({
      [field]: { $regex: escapedSearch, $options: "i" },
    })).concat(mongoose.isValidObjectId(search.trim())
      ? [{ studentId: new mongoose.Types.ObjectId(search.trim()) }] : []),
  } }] : [];

  const skip = (page - 1) * pageSize;

  const pipeline = [
    { $match: match },

    // Exclude history belonging to normal students.
    {
      $lookup: {
        from: Student.collection.name,
        let: { historyStudentId: "$studentId" },
        pipeline: [
          {
            $match: {
              $expr: {
                $eq: ["$_id", "$$historyStudentId"],
              },
              studentType: "ADVISING",
            },
          },
          {
            $project: {
              _id: 1,
              studentNumber: 1,
            },
          },
        ],
        as: "student",
      },
    },

    { $unwind: "$student" },
    ...searchStages,

    {
      $facet: {
        data: [
          { $sort: { occurredAt: -1, _id: -1 } },
          { $skip: skip },
          { $limit: pageSize },
          {
            $project: {
              _id: 0,
              id: { $toString: "$_id" },
              studentId: { $toString: "$studentId" },
              studentNumber: "$student.studentNumber",
              scheduleId: { $toString: "$scheduleId" },
              scheduleVersion: 1,
              action: 1,
              staffUserId: { $toString: "$staffUserId" },
              staffName: 1,
              staffEmail: 1,
              staffRole: 1,
              occurredAt: 1,
              reopeningReason: 1,
            },
          },
        ],
        count: [{ $count: "total" }],
      },
    },
  ];

  const [result] = await ScheduleActivityHistory.aggregate(pipeline);

  const data = result?.data ?? [];
  const total = result?.count?.[0]?.total ?? 0;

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
