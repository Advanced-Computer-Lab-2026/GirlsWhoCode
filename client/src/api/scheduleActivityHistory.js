
import http from "./http.js";

export async function getScheduleActivityHistory(
  { page = 1, pageSize = 20, action = "", dateFrom = "", dateTo = "", search = "" } = {},
  { signal } = {},
) {
  const response = await http.get("/schedule-activity-history", {
    params: {
      page,
      pageSize,
      ...(action ? { action } : {}),
      ...(dateFrom ? { dateFrom } : {}),
      ...(dateTo ? { dateTo } : {}),
      ...(search.trim() ? { search: search.trim() } : {}),
    },
    signal,
  });

  return response.data;
}

export async function getStudentScheduleActivityHistory(
  studentId,
  { page = 1, pageSize = 20, action = "", dateFrom = "", dateTo = "", search = "" } = {},
  { signal } = {},
) {
  const response = await http.get(
    `/advising-students/${encodeURIComponent(studentId)}/schedule-activity-history`,
    {
      params: {
        page,
        pageSize,
        ...(action ? { action } : {}),
        ...(dateFrom ? { dateFrom } : {}),
        ...(dateTo ? { dateTo } : {}),
        ...(search.trim() ? { search: search.trim() } : {}),
      },
      signal,
    },
  );

  return response.data;
}
