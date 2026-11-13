import api from '../lib/api.js';

export async function readCalendarConnection({ signal } = {}) {
  const response = await api.get('/calendar/status', { signal });
  return response.data.data;
}

export async function startGoogleConnection() {
  const response = await api.get('/calendar/google/start');
  return response.data.data.authorizationUrl;
}

export async function synchronizeCalendar(termId) {
  const response = await api.post('/calendar/sync', { termId });
  return response.data.data;
}

export async function disconnectGoogleCalendar() {
  const response = await api.post('/calendar/disconnect', {});
  return response.data.data;
}
