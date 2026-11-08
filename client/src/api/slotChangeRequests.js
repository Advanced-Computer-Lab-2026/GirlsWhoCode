import api from '../lib/api.js';

export async function getMySlotChangeRequests(termId, signal) {
  const response = await api.get('/slot-change-requests/mine', { params: { termId }, signal });
  return response.data.data;
}

export async function createSlotChangeRequest(input) {
  const response = await api.post('/slot-change-requests', input);
  return response.data.data;
}

export async function withdrawSlotChangeRequest(requestId) {
  const response = await api.post(`/slot-change-requests/${encodeURIComponent(requestId)}/withdraw`);
  return response.data.data;
}
