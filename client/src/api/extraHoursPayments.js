import api from './http.js';

export async function getPaymentChoice(requestId, { signal } = {}) {
  return (await api.get(`/extra-hours-payments/${encodeURIComponent(requestId)}/choice`, { signal })).data.data;
}

export async function confirmPaymentChoice(requestId, choice, { signal } = {}) {
  return (await api.post(`/extra-hours-payments/${encodeURIComponent(requestId)}/choice`, { choice }, { signal })).data.data;
}
