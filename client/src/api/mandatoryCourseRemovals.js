
import http from "./http.js";

export async function getMandatoryCourseRemovalRequests(
  {
    page = 1,
    pageSize = 20,
    search = "",
    advisorId = "",
    status = "",
    submittedDate = "",
  } = {},
  { signal } = {}
) {
  const response = await http.get(
    "/coordinator/mandatory-course-removals",
    {
      params: {
        page,
        pageSize,
        search,
        advisorId,
        status,
        submittedDate,
      },
      signal,
    }
  );

  return response.data;
}

export async function getMandatoryRemovalFilterOptions(
  { signal } = {}
) {
  const response = await http.get(
    "/coordinator/mandatory-course-removals/filter-options",
    { signal }
  );

  return response.data.data;
}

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
