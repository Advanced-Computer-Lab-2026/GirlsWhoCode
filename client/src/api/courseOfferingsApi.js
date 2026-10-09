// Course Offerings resource boundary. The approved shared http.js is absent on
// this branch; retain the existing fetch transport until its owner supplies it.
// This module neither authenticates users nor issues CSRF tokens.
async function request(path, { method = 'GET', body, csrfToken = '', signal } = {}) {
  let response;
  try {
    response = await fetch(`/api/course-offerings${path}`, {
      method, credentials: 'include', signal,
      ...((body !== undefined || (method !== 'GET' && csrfToken)) ? { headers: {
        ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
        ...(method !== 'GET' && csrfToken ? { 'X-CSRF-Token': csrfToken } : {}),
      } } : {}),
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
  } catch (error) {
    if (signal?.aborted || error.name === 'AbortError') throw error;
    throw { code: 'NETWORK_ERROR', message: 'Cannot reach the server.' };
  }
  if (response.ok && response.status === 204) return undefined;
  let envelope;
  try { envelope = await response.json(); }
  catch {
    if (signal?.aborted) throw new DOMException('Request cancelled.', 'AbortError');
    throw { status: response.status, code: 'INVALID_RESPONSE', message: 'The server returned an unreadable response. Please try again.' };
  }
  if (!response.ok) throw { status: response.status, code: envelope?.error?.code ?? 'REQUEST_FAILED',
    message: envelope?.error?.message ?? 'The request failed.', ...(envelope?.error?.details ? { details: envelope.error.details } : {}) };
  if (!envelope || !Object.hasOwn(envelope, 'data')) throw { status: response.status, code: 'INVALID_RESPONSE', message: 'The server returned an incomplete response. Please try again.' };
  return envelope;
}
export const createOffering = (body, options) => request('', { ...options, method: 'POST', body });
export const listOfferings = ({ termId, page = 1, pageSize = 20 }, options) =>
  request(`?${new URLSearchParams({ termId, page, pageSize })}`, options);
export const getOffering = (offeringId, termId, options) =>
  request(`/${encodeURIComponent(offeringId)}?${new URLSearchParams({ termId })}`, options);
export const updateOffering = (offeringId, termId, body, options) =>
  request(`/${encodeURIComponent(offeringId)}?${new URLSearchParams({ termId })}`, { ...options, method: 'PATCH', body });
export const updateSlot = (offeringId, slotId, termId, body, options) =>
  request(`/${encodeURIComponent(offeringId)}/slots/${encodeURIComponent(slotId)}?${new URLSearchParams({ termId })}`, { ...options, method: 'PATCH', body });

export const deleteOffering = (offeringId, termId, options) =>
  request(`/${encodeURIComponent(offeringId)}?${new URLSearchParams({ termId })}`, { ...options, method: 'DELETE' });
export const deleteSlot = (offeringId, slotId, termId, options) =>
  request(`/${encodeURIComponent(offeringId)}/slots/${encodeURIComponent(slotId)}?${new URLSearchParams({ termId })}`, { ...options, method: 'DELETE' });
