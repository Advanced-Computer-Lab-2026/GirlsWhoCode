// Temporary adapter until the approved shared client exists; no alternate auth.
async function patch(path, termId, changes, { csrfToken = '', signal } = {}) {
  let response;
  try {
    response = await fetch(`/api/course-offerings${path}?${new URLSearchParams({ termId })}`, {
      method: 'PATCH', credentials: 'include', signal,
      headers: { 'Content-Type': 'application/json', ...(csrfToken ? { 'X-CSRF-Token': csrfToken } : {}) },
      body: JSON.stringify(changes),
    });
  } catch (error) {
    if (error.name === 'AbortError') throw error;
    throw { code: 'NETWORK_ERROR', message: 'Cannot reach the server.' };
  }
  const body = await response.json();
  if (!response.ok) throw { status: response.status, ...body.error };
  return body;
}
export const updateOfferingDemo = (offeringId, termId, changes, options) => patch(`/${encodeURIComponent(offeringId)}`, termId, changes, options);
export const updateSlotDemo = (offeringId, slotId, termId, changes, options) => patch(`/${encodeURIComponent(offeringId)}/slots/${encodeURIComponent(slotId)}`, termId, changes, options);
