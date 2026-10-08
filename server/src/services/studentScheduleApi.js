import api from '../lib/api.js';

export async function getStudentSchedule(studentId, termId, { signal } = {}) {
  const response = await api.get(
    `/students/${studentId}/schedule`,
    { params: { termId }, signal },
  );

  return response.data.data.schedule;
}