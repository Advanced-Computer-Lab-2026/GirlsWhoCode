import api from './http.js';

// Intentionally GET-only until an authoritative billing integration is validated.
export async function getDeferralEligibility(requestId, { signal } = {}) {
  return (await api.get(`/extra-hours-payments/${encodeURIComponent(requestId)}/deferral-eligibility`, { signal })).data.data;
}
