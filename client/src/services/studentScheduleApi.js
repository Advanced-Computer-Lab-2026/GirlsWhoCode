import api from '../lib/api.js';

export async function getStudentSchedule(studentId, termId, { signal } = {}) {
  const response = await api.get(
    `/students/${studentId}/schedule`,
    { params: { termId }, signal },
  );

  return response.data.data.schedule;
}
export async function getEligibleSwapGroups(studentId, termId, { signal } = {}) {
  const response = await api.get(
    `/students/${encodeURIComponent(studentId)}/eligible-swap-groups`,
    { params: { termId }, signal },
  );

  return response.data.data;
}