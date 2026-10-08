import http from "./http.js";

export async function getRegisteredCourses(
  studentId,
  termId,
  { signal } = {},
) {
  const response = await http.get(
    `/students/${studentId}/registered-courses`,
    {
      params: { termId },
      signal,
    },
  );

  return response.data;
}

export async function getRegisteredCourseDetails(
  studentId,
  courseOfferingId,
  termId,
  { signal } = {},
) {
  const response = await http.get(
    `/students/${studentId}/registered-courses/${courseOfferingId}`,
    {
      params: { termId },
      signal,
    },
  );

  return response.data;
}