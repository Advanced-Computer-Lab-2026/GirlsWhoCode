import http from "./http.js";
import { notifyStudentWorkflowUpdated } from './studentWorkflowUpdates.js';

export async function getStandardScheduleAvailability({ termId, major, semester, groupId }, signal) {
  const { data } = await http.get('/students/standard-schedule-availability', {
    params: { termId, major, semester, ...(groupId && { groupId }) }, signal,
  });
  const counts = data?.data;
  const categories = groupId ? ['assign', 'reassign', 'blocked', 'sameGroup'] : ['assign', 'reassign', 'blocked'];
  if (!['matching', ...categories].every(field =>
    Number.isSafeInteger(counts?.[field]) && counts[field] >= 0)
    || counts.matching !== categories.reduce((sum, field) => sum + counts[field], 0)) {
    throw new Error('The student availability response could not be read.');
  }
  return counts;
}

export async function getStandardScheduleStatuses(termId, studentIds, signal) {
  if (!studentIds.length) return new Map();
  const { data } = await http.get('/students/standard-schedule-status', {
    params: { termId, studentIds: studentIds.join(',') }, signal,
  });
  return new Map(data.data.map(status => [status.studentId, status]));
}

export async function assignStandardSchedule(
  studentId,
  termId,
  templateId,
  { signal, mode, expectedRevision, templateUpdatedAt } = {},
) {
  const response = await http.patch(
    `/students/${studentId}/standard-schedule`,
    {
      termId,
      templateId,
      mode,
      expectedRevision,
      templateUpdatedAt,
    },
    { signal },
  );

  notifyStudentWorkflowUpdated();
  return response.data;
}