
const REQUEST_CONFIG = {
  group_swap: {
    pendingStatus: "OPEN",
    statuses: ["OPEN", "COMPLETED", "WITHDRAWN", "EXPIRED"],
  },
  slot_change: {
    pendingStatus: "PENDING",
    statuses: ["PENDING", "APPROVED", "REJECTED", "WITHDRAWN"],
  },
  mandatory_course_removal: {
    pendingStatus: "PENDING",
    statuses: ["PENDING", "APPROVED", "REJECTED"],
  },
  exit_exam: {
    pendingStatus: "PENDING",
    statuses: ["PENDING", "APPROVED", "REJECTED"],
  },
};

export function getRequestState(requestType, status) {
  const config = REQUEST_CONFIG[requestType];

  if (!config || !config.statuses.includes(status)) {
    return null;
  }

  return {
    requestType,
    status,
    isPending: status === config.pendingStatus,
  };
}
