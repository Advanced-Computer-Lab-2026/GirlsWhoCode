
export function groupPendingWork(students, groupBy) {
  const supportedGroups = [
    "studentType",
    "requestType",
    "advisor",
  ];

  if (!supportedGroups.includes(groupBy)) {
    throw new TypeError("Invalid grouping option.");
  }

  const groups = new Map();

  for (const student of students) {
    let keys;

    if (groupBy === "studentType") {
      keys = [student.studentType];
    } else if (groupBy === "advisor") {
      keys = [
        student.assignedAdvisor?.id ?? "unassigned",
      ];
    } else {
      keys = [
        ...new Set(
          student.requests
            .filter((request) => request.isPending)
            .map((request) => request.requestType),
        ),
      ];

      if (keys.length === 0) {
        keys = ["no_pending_requests"];
      }
    }

    for (const key of keys) {
      if (!groups.has(key)) {
        groups.set(key, {
          key,
          studentCount: 0,
          pendingRequestCount: 0,
        });
      }

      const group = groups.get(key);
      group.studentCount += 1;

      group.pendingRequestCount +=
        groupBy === "requestType"
          ? student.requests.filter(
              (request) =>
                request.isPending &&
                request.requestType === key,
            ).length
          : student.pendingRequestCount;
    }
  }

  return [...groups.values()];
}
