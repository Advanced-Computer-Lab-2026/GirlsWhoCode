import api from './http.js';

export async function getStaffSlotChangeRequests(
  { page = 1, pageSize = 20 },
  signal,
) {
  const response = await api.get('/slot-change-requests', {
    params: { page, pageSize },
    signal,
  });

  return response.data;
}