import http from './http.js';
const base = id => `/extra-hours-payments/${encodeURIComponent(id)}/confirmation`;
export const getExtraHoursConfirmation = async (id, { signal } = {}) => (await http.get(base(id), { signal })).data.data;
export const downloadExtraHoursConfirmation = async (id, { signal } = {}) => {
  const response = await http.get(`${base(id)}/download`, { signal, responseType: 'blob' });
  if (!response.headers['content-type']?.startsWith('text/plain') || !(response.data instanceof Blob) || !response.data.size) {
    throw new Error('The server did not return a confirmation document.');
  }
  return response.data;
};
