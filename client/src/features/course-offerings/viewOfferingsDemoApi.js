// Temporary read adapter until the approved shared HTTP client lands.
// Cookie credentials are forwarded; this adapter never supplies identity.
async function read(path, { signal } = {}) {
  let response;
  try {
    response = await fetch(`/api/course-offerings${path}`, { credentials: 'include', signal });
  } catch (error) {
    if (error.name === 'AbortError') throw error;
    throw { code: 'NETWORK_ERROR', message: 'Cannot reach the server.' };
  }
  const body = await response.json();
  if (!response.ok) throw { status: response.status, ...body.error };
  return body;
}
export function listOfferingsDemo({ termId, page = 1, pageSize = 20 }, options) {
  return read(`?${new URLSearchParams({ termId, page, pageSize })}`, options);
}
export function getOfferingDemo(offeringId, termId, options) {
  return read(`/${encodeURIComponent(offeringId)}?${new URLSearchParams({ termId })}`, options);
}
