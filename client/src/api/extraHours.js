import http from './http.js';
const base = '/extra-hours-requests';
export const listExtraHours = async (params, { signal } = {}) => (await http.get(base, { params, signal })).data;
export const getExtraHours = async (id, { signal } = {}) => (await http.get(`${base}/${encodeURIComponent(id)}`, { signal })).data;
export const getExtraHoursContext = async (studentId, termId, { signal } = {}) => (await http.get(`${base}/context`, { params: { studentId, termId }, signal })).data;
export const getExtraHoursOptions = async ({ signal } = {}) => (await http.get(`${base}/filter-options`, { signal })).data;
export const createExtraHours = async (input, { signal } = {}) => (await http.post(base, input, { signal })).data;
export const decideExtraHours = async (id, input, { signal } = {}) => (await http.post(`${base}/${encodeURIComponent(id)}/decision`, input, { signal })).data;
export const getExtraHoursTerms = async ({ signal } = {}) => (await http.get('/academic-terms', { signal })).data;
