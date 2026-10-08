import http from "./http.js";

export async function createStandardScheduleTemplate(
  templateData,
  { signal } = {},
) {
  const response = await http.post(
    "/standard-schedule-templates",
    templateData,
    { signal },
  );

  return response.data;
}

export async function updateStandardScheduleTemplate(
  templateId,
  templateData,
  { signal } = {},
) {
  const response = await http.patch(
    `/standard-schedule-templates/${templateId}`,
    templateData,
    { signal },
  );

  return response.data;
}