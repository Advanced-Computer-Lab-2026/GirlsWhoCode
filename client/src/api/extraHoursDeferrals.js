import api from './http.js';

// Read path is mounted. Confirmation route remains unmounted.
export async function getDeferralEligibility(requestId, { signal } = {}) {
  return (await api.get(`/extra-hours-payments/${encodeURIComponent(requestId)}/deferral-eligibility`, { signal })).data.data;
}

export async function confirmDeferral(requestId, { signal } = {}) {
  return (await api.post(`/extra-hours-payments/${encodeURIComponent(requestId)}/deferral`, {}, { signal })).data.data;
}
