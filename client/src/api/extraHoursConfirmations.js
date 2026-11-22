import http from './http.js';
const base = id => `/extra-hours-payments/${encodeURIComponent(id)}/confirmation`;
export const getExtraHoursConfirmation = async (id, { signal } = {}) => (await http.get(base(id), { signal })).data.data;
export const downloadExtraHoursConfirmation = async (id, { signal } = {}) => {
  const response = await http.get(`${base(id)}/download`, { signal, responseType: 'blob' });
  if (!['text/plain', 'application/pdf'].includes(response.headers['content-type']?.split(';')[0]) || !(response.data instanceof Blob) || !response.data.size) {
    throw new Error('The server did not return a confirmation document.');
  }
  return response.data;
};

// Historical documents identify a specific financial row, not the request's current state.
const recordBase = (requestId, recordId) => `${base(requestId)}/records/${encodeURIComponent(recordId)}`;
export const getExtraHoursRecordDocument = async (requestId, recordId, { signal } = {}) =>
  (await http.get(recordBase(requestId, recordId), { signal })).data.data;
export const downloadExtraHoursRecordDocument = async (requestId, recordId, { signal } = {}) => {
  const response = await http.get(`${recordBase(requestId, recordId)}/download`, { signal, responseType: 'blob' });
  if (response.headers['content-type']?.split(';')[0] !== 'application/pdf'
      || !(response.data instanceof Blob) || !response.data.size) {
    throw new Error('The server did not return a verified PDF document.');
  }
  return response.data;
};
