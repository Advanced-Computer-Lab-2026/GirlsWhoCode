import api from './http.js';

export async function getPaymentEligibility(requestId, { signal } = {}) {
  return (await api.get(`/extra-hours-payments/${encodeURIComponent(requestId)}/payment-eligibility`, { signal })).data.data;
}

export async function getPaymentChoice(requestId, { signal } = {}) {
  return (await api.get(`/extra-hours-payments/${encodeURIComponent(requestId)}/choice`, { signal })).data.data;
}

export async function confirmPaymentChoice(requestId, choice, { signal } = {}) {
  return (await api.post(`/extra-hours-payments/${encodeURIComponent(requestId)}/choice`, { choice }, { signal })).data.data;
}
