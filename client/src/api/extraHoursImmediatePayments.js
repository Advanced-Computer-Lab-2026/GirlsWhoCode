import http from './http.js';
const base = id => `/extra-hours-payments/${encodeURIComponent(id)}`;
export const getImmediatePayment = async (id, { signal } = {}) => (await http.get(`${base(id)}/immediate-payment`, { signal })).data.data;
export const payExtraHoursWallet = async (id, { signal } = {}) => (await http.post(`${base(id)}/wallet-payment`, {}, { signal })).data.data;
export const startExtraHoursGateway = async (id, { signal } = {}) => (await http.post(`${base(id)}/gateway-payment`, {}, { signal })).data.data;
export const reconcileExtraHoursGateway = async (id, { signal } = {}) => (await http.post(`${base(id)}/gateway-reconcile`, {}, { signal })).data.data;

export const retryExtraHoursGateway = async (id, { signal } = {}) => (await http.post(`${base(id)}/gateway-retry`, {}, { signal })).data.data;
