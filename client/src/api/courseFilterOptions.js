
import api from "../lib/api.js";

export async function getCourseFilterOptions({ signal } = {}) {
  const response = await api.get(
    "/course-filter-options",
    { signal }
  );

  return response.data;
}
