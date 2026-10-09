import http from "./http.js";

export async function assignStandardSchedule(
  studentId,
  termId,
  templateId,
  { signal } = {},
) {
  const response = await http.patch(
    `/students/${studentId}/standard-schedule`,
    {
      termId,
      templateId,
    },
    { signal },
  );

  return response.data;
}