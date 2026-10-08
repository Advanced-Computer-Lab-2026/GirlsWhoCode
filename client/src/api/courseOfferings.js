import http from "./http.js";

export async function updateCourseOfferingPublication(
  offeringId,
  isPublished,
) {
  const response = await http.patch(
    `/course-offerings/${offeringId}/publication`,
    {
      isPublished,
    },
  );

  return response.data;
}
