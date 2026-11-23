async function request(path, { method = 'GET', body, csrfToken = '', signal, absolute = false } = {}) {
  // Obtain the current session token for each mutation; never continue if issuance fails.
  if (method !== 'GET' && !csrfToken) {
    const issued = await request('/api/auth/csrf-token', { signal, absolute: true });
    csrfToken = issued?.data?.csrfToken;
    if (typeof csrfToken !== 'string' || !csrfToken) throw {
      code: 'CSRF_TOKEN_UNAVAILABLE', message: 'Refresh your session before submitting this change.',
    };
  }
  let response;
  try {
    response = await fetch(absolute ? path : `/api/course-offerings${path}`, {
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

async function allLookupPages(path, options) {
  const values = [];
  for (let page = 1; ; page += 1) {
    const result = await request(`${path}?${new URLSearchParams({ page, pageSize: 100 })}`, { ...options, absolute: true });
    if (!Array.isArray(result.data) || !Number.isInteger(result.meta?.totalPages)) {
      throw { code: 'INVALID_RESPONSE', message: 'Selection options could not be read.' };
    }
    values.push(...result.data);
    if (page >= result.meta.totalPages) return values;
  }
}
export const getOfferingCourses = (options) => allLookupPages('/api/courses', options);
export const getOfferingInstructors = (options) => allLookupPages('/api/course-offerings/lookups/instructors', options);
export const getOfferingTerms = async (options) => {
  const result = await request('/api/academic-terms', { ...options, absolute: true });
  if (!Array.isArray(result.data)) throw { code: 'INVALID_RESPONSE', message: 'Academic terms could not be read.' };
  return result.data;
};
export const listOfferings = ({ termId, page = 1, pageSize = 20 }, options) =>
  request(`?${new URLSearchParams({ termId, page, pageSize })}`, options);
export const getOffering = (offeringId, termId, options) =>
  request(`/${encodeURIComponent(offeringId)}?${new URLSearchParams({ termId })}`, options);
export const updateOffering = (offeringId, termId, body, options) =>
  request(`/${encodeURIComponent(offeringId)}?${new URLSearchParams({ termId })}`, { ...options, method: 'PATCH', body });
export const addOfferingSlot = (offeringId, termId, body, options) =>
  request(`/${encodeURIComponent(offeringId)}/slots?${new URLSearchParams({ termId })}`, { ...options, method: 'POST', body });
export const updateSlot = (offeringId, slotId, termId, body, options) =>
  request(`/${encodeURIComponent(offeringId)}/slots/${encodeURIComponent(slotId)}?${new URLSearchParams({ termId })}`, { ...options, method: 'PATCH', body });

export const deleteOffering = (offeringId, termId, options) =>
  request(`/${encodeURIComponent(offeringId)}?${new URLSearchParams({ termId })}`, { ...options, method: 'DELETE' });
export const deleteSlot = (offeringId, slotId, termId, options) =>
  request(`/${encodeURIComponent(offeringId)}/slots/${encodeURIComponent(slotId)}?${new URLSearchParams({ termId })}`, { ...options, method: 'DELETE' });
