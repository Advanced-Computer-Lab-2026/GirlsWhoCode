
import { readStudentDirectory } from "../student-management/readDirectory.js";
import { readStudentRequests } from "./readStudentRequests.js";

export async function readPendingWork(options = {}) {
  const {
    studentType,
    advisorId,
    page = 1,
    pageSize = 20,
  } = options;

  const directory = await readStudentDirectory({
    studentType,
    advisorId,
    page,
    pageSize,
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
