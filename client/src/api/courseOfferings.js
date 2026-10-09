import http from "./http.js";

export async function getCourseOfferings(
  termId,
  page = 1,
  pageSize = 20,
  { signal } = {},
) {
  const response = await http.get("/course-offerings", {
    params: {
      termId,
      page,
      pageSize,
    },
    signal,
  });

  return { ...response.data, data: response.data.data.map((offering) => ({
    ...offering,
    // Keep this legacy consumer contract while Req23 retains its immutable ID.
    courseId: offering.course === undefined ? offering.courseId : offering.course,
  })) };
}

export async function updateCourseOfferingPublication(
  offeringId,
  isPublished,
  { signal } = {},
) {
  const response = await http.patch(
    `/course-offerings/${offeringId}/publication`,
    { isPublished },
    { signal },
  );

  return response.data;
}