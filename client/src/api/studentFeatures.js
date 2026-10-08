import api from '../lib/api.js';

export async function getStudentSchedule(studentId, termId, { signal } = {}) {
  const response = await api.get(
    `/students/${encodeURIComponent(studentId)}/schedule`,
    { params: { termId }, signal },
  );

  return response.data.data;
}

export async function getEligibleSwapGroups(studentId, termId, { signal } = {}) {
  const response = await api.get(
    `/students/${encodeURIComponent(studentId)}/eligible-swap-groups`,
    { params: { termId }, signal },
  );

  return response.data.data;
}
export async function getMandatoryCourseCandidates(
  studentId,
  termId,
  { signal } = {},
) {
  const response = await api.get(
    `/students/${encodeURIComponent(studentId)}/mandatory-course-candidates`,
    { params: { termId }, signal },
  );

  return response.data.data;
}