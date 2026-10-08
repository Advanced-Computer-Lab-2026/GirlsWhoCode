import http from "./http.js";

export async function getStandardScheduleTemplates(
  termId,
  page = 1,
  pageSize = 20,
  { signal } = {},
) {
  const response = await http.get("/standard-schedule-templates", {
    params: {
      termId,
      page,
      pageSize,
    },
    signal,
  });

  return response.data;
}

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

export async function updateStandardScheduleTemplatePublication(
  templateId,
  publicationStatus,
  { signal } = {},
) {
  const response = await http.patch(
    `/standard-schedule-templates/${templateId}/publication`,
    {
      publicationStatus,
    },
    { signal },
  );

  return response.data;
}