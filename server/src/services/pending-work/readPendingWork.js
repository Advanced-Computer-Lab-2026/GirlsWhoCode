
import mongoose from "mongoose";

import { Student } from "../../models/Student.js";
import { User } from "../../models/User.js";
import { SwapRequest } from "../../models/SwapRequest.js";
import { SlotChangeRequest } from "../../models/SlotChangeRequest.js";
import { ExtraHoursRequest } from "../../models/ExtraHoursRequest.js";
import { MandatoryCourseRemovalRequest } from "../../models/MandatoryCourseRemovalRequest.js";
import { ExitExamRequest } from "../../models/ExitExamRequest.js";

import { mapStudentDirectoryResult } from "../student-management/response.js";
import { buildPendingWorkPipeline } from "./query.js";
import { readStudentRequests } from "./readStudentRequests.js";

export async function readPendingWork(options = {}) {
  const {
    studentType,
    advisorId,
    requestType,
    page = 1,
    pageSize = 20,
  } = options;

  const pipeline = buildPendingWorkPipeline(
    {
      studentType,
      advisorId,
      requestType,
      page,
      pageSize,
    },
    {
      userCollection: User.collection.name,

      requestCollections: {
        group_swap: SwapRequest.collection.name,
        slot_change: SlotChangeRequest.collection.name,
        extra_hours: ExtraHoursRequest.collection.name,
        mandatory_course_removal:
          MandatoryCourseRemovalRequest.collection.name,
        exit_exam: ExitExamRequest.collection.name,
      },

      castId: (id) => new mongoose.Types.ObjectId(id),
    },
  );

  const [result] = await Student.aggregate(pipeline);

  const total = result?.count?.[0]?.total ?? 0;

  const directory = mapStudentDirectoryResult({
    data: result?.data ?? [],
    meta: {
      page,
      pageSize,
      total,
      totalPages: Math.ceil(total / pageSize),
    },
  });

  const studentIds = directory.data.map(
    (student) => student.id,
  );

  const requestsByStudent = await readStudentRequests(
    studentIds,
  );

  const students = directory.data.map((student) => {
    const requests =
      requestsByStudent.get(student.id) ?? [];

    return {
      ...student,
      requests,
      pendingRequestCount: requests.filter(
        (request) => request.isPending,
      ).length,
    };
  });

  return {
    data: students,
    meta: directory.meta,
  };
}
