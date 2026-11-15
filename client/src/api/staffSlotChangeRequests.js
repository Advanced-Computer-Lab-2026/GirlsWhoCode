import api from './http.js';
import { notifyStudentWorkflowUpdated } from './studentWorkflowUpdates.js';

export async function getStaffSlotChangeRequests(
  { page = 1, pageSize = 20, ...criteria },
  signal,
) {
  const params = {
    page,
    pageSize,
    ...Object.fromEntries(
      Object.entries(criteria).filter(
        ([, value]) => value !== '' && value !== undefined,
      ),
    ),
  };

  const response = await api.get('/slot-change-requests', {
    params,
    signal,
  });

  return response.data;
}
export async function getStaffSlotChangeRequest(requestId, signal) {
  const response = await api.get(
    `/slot-change-requests/staff/${encodeURIComponent(requestId)}`,
    { signal },
  );

  return response.data;
}
export async function getStaffSlotChangeComparison(requestId, signal) {
  const response = await api.get(
    `/slot-change-requests/staff/${encodeURIComponent(requestId)}/comparison`,
    { signal },
  );

  return response.data;
}
export async function decideStaffSlotChangeRequest(requestId, input) {
  const response = await api.post(
    `/slot-change-requests/staff/${encodeURIComponent(requestId)}/decision`,
    input,
  );

  notifyStudentWorkflowUpdated();
  return response.data;
}