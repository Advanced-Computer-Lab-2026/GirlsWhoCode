// Temporary Requirement 22 demonstration adapter. Replace with the team's
// shared HTTP client/resource module when it lands; never use this as auth.
export async function createOfferingDemo(payload, { csrfToken = '', signal } = {}) {
  let response;
  try {
    response = await fetch('/api/course-offerings', {
      method: 'POST', credentials: 'include', signal,
      headers: { 'Content-Type': 'application/json', ...(csrfToken ? { 'X-CSRF-Token': csrfToken } : {}) },
      body: JSON.stringify(payload),
    });
  } catch (error) {
    if (error.name === 'AbortError') throw error;
    throw { code: 'NETWORK_ERROR', message: 'Cannot reach the server.' };
  }
  const body = await response.json();
  if (!response.ok) throw { status: response.status, ...body.error };
  return body;
}
