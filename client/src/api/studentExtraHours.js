import api from './http.js';

export async function getStudentExtraHours({ page = 1, signal } = {}) {
  const response = await api.get('/student-extra-hours', { params: { page }, signal });
  if (!Array.isArray(response.data?.data?.items)) throw new Error('Extra-hours response unavailable.');
  return response.data.data;
}
