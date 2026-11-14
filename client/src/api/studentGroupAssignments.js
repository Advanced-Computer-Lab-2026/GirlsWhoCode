import http from "./http.js";
import { notifyStudentWorkflowUpdated } from './studentWorkflowUpdates.js';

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

  notifyStudentWorkflowUpdated();
  return response.data;
}