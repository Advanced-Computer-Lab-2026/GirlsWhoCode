

import http from "./http.js";

// Requirement 65: Fetch requests.
export async function getMandatoryCourseRemovalRequests(
  { page = 1, pageSize = 20 } = {},
  { signal } = {}
) {
  const response = await http.get(
    "/coordinator/mandatory-course-removals",
    {
      params: { page, pageSize },
      signal,
    }
  );

  return response.data;
}

// Requirement 69: Approve or reject a request.
export async function decideMandatoryCourseRemovalRequest(
  requestId,
  { decision, responseNote }
) {
  const response = await http.patch(
    `/coordinator/mandatory-course-removals/${requestId}/decision`,
    {
      decision,
      responseNote,
    }
  );

  return response.data;
}
