import http from "./http.js";

export async function getBachelorProjectOptions(
  studentId,
  termId,
  { signal } = {},
) {
  const response = await http.get(
    `/students/${studentId}/bachelor-project/options`,
    {
      params: termId ? { termId } : {},
      signal,
    },
  );

  return response.data.data;
}

export async function assignBachelorProject(studentId, payload) {
  const response = await http.post(
    `/students/${studentId}/bachelor-project`,
    payload,
  );

  return response.data;
}