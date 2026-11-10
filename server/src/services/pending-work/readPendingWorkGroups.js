
import mongoose from "mongoose";

import { Student } from "../../models/Student.js";
import { User } from "../../models/User.js";
import { SwapRequest } from "../../models/SwapRequest.js";
import { SlotChangeRequest } from "../../models/SlotChangeRequest.js";
import { ExtraHoursRequest } from "../../models/ExtraHoursRequest.js";
import { MandatoryCourseRemovalRequest } from "../../models/MandatoryCourseRemovalRequest.js";
import { ExitExamRequest } from "../../models/ExitExamRequest.js";

import { buildPendingWorkPipeline } from "./query.js";

const REQUEST_SOURCES = {
  group_swap: {
    model: SwapRequest,
    studentField: "requesterStudentId",
    match: { status: "OPEN" },
  },
  slot_change: {
    model: SlotChangeRequest,
    studentField: "studentId",
    match: { status: "PENDING" },
  },
  extra_hours: {
    model: ExtraHoursRequest,
    studentField: "studentId",
    match: {
      requestStatus: "SUBMITTED",
      coordinatorDecision: "PENDING",
    },
  },
  mandatory_course_removal: {
    model: MandatoryCourseRemovalRequest,
    studentField: "studentId",
    match: { status: "PENDING" },
  },
  exit_exam: {
    model: ExitExamRequest,
    studentField: "studentId",
    match: { status: "PENDING" },
  },
};

export function buildPendingWorkSummaryPipeline(options = {}) {
  const requestCollections = Object.fromEntries(
    Object.entries(REQUEST_SOURCES).map(
      ([type, source]) => [
        type,
        source.model.collection.name,
      ],
    ),
  );

  // Reuse the existing dashboard filters.
  // Remove the paginated results facet.
  const matchingStages = buildPendingWorkPipeline(
    {
      ...options,
      page: 1,
      pageSize: 20,
    },
    {
      userCollection: User.collection.name,
      requestCollections,
      castId: (id) => new mongoose.Types.ObjectId(id),
    },
  ).slice(0, -1);

  // Count pending requests of each type per student.
  const requestCountLookups = Object.entries(
    REQUEST_SOURCES,
  ).map(([type, source]) => ({
    $lookup: {
      from: source.model.collection.name,
      localField: "_id",
      foreignField: source.studentField,
      as: `_count_${type}`,
      pipeline: [
        { $match: source.match },
        { $count: "count" },
      ],
    },
  }));

  const countFields = Object.fromEntries(
    Object.keys(REQUEST_SOURCES).map((type) => [
      type,
      {
        $ifNull: [
          {
            $arrayElemAt: [
              `$_count_${type}.count`,
              0,
            ],
          },
          0,
        ],
      },
    ]),
  );

  return [
    ...matchingStages,
    ...requestCountLookups,

    {
      $set: {
        requestCounts: countFields,
      },
    },

    {
      $set: {
        pendingRequestCount: {
          $sum: Object.keys(REQUEST_SOURCES).map(
            (type) => `$requestCounts.${type}`,
          ),
        },
      },
    },

    {
      $facet: {
        // Group 1: Normal vs Advising students
        byStudentType: [
          {
            $group: {
              _id: "$studentType",
              studentCount: { $sum: 1 },
              pendingRequestCount: {
                $sum: "$pendingRequestCount",
              },
            },
          },
          { $sort: { _id: 1 } },
        ],

        // Group 2: Assigned advisor
        byAdvisor: [
          {
            $group: {
              _id: "$assignedAdvisorId",
              studentCount: { $sum: 1 },
              pendingRequestCount: {
                $sum: "$pendingRequestCount",
              },
            },
          },
          { $sort: { _id: 1 } },
        ],

        // Group 3: Pending request type
        byRequestType: [
          {
            $project: {
              counts: {
                $objectToArray: "$requestCounts",
              },
            },
          },
          { $unwind: "$counts" },
          {
            $match: {
              "counts.v": { $gt: 0 },
            },
          },
          {
            $group: {
              _id: "$counts.k",
              studentCount: { $sum: 1 },
              pendingRequestCount: {
                $sum: "$counts.v",
              },
            },
          },
          { $sort: { _id: 1 } },
        ],
      },
    },
  ];
}

function normalizeGroups(groups = []) {
  return groups.map((group) => ({
    key:
      group._id == null
        ? "unassigned"
        : String(group._id),
    studentCount: group.studentCount,
    pendingRequestCount: group.pendingRequestCount,
  }));
}

// Internal service only.
// HTTP authorization must be enforced by the caller.
export async function readPendingWorkGroups(options = {}) {
  const pipeline = buildPendingWorkSummaryPipeline(options);

  const [result] = await Student.aggregate(pipeline);

  return {
    byStudentType: normalizeGroups(
      result?.byStudentType,
    ),
    byAdvisor: normalizeGroups(
      result?.byAdvisor,
    ),
    byRequestType: normalizeGroups(
      result?.byRequestType,
    ),
  };
}
