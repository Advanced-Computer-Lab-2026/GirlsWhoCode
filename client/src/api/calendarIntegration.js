import api from '../lib/api.js';

export async function readCalendarConnection({ signal } = {}) {
  const response = await api.get('/calendar/status', { signal, timeout: 12000 });
  return response.data.data;
}

export async function startGoogleConnection() {
  const response = await api.get('/calendar/google/start', { timeout: 12000 });
  return response.data.data.authorizationUrl;
}

export async function synchronizeCalendar(termId) {
  const response = await api.post('/calendar/sync', { termId }, { timeout: 60000 });
  return response.data.data;
}

export async function disconnectGoogleCalendar() {
  const response = await api.post('/calendar/disconnect', {}, { timeout: 15000 });
  return response.data.data;
}
