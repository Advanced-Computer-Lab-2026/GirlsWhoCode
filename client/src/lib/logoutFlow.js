// Resolve logout only after server acknowledgement or verified session absence.
export async function endSession(api) {
  const post = () => api.post('/auth/logout', undefined, { timeout: 15000 });
  try {
    try { await post(); }
    catch (error) {
      if (error?.response?.data?.error?.code !== 'CSRF_INVALID') throw error;
      // The interceptor obtains a fresh token on each request.
      await post();
    }
  } catch (error) {
    // A lost response can occur after the server has destroyed the session.
    try { await api.get('/auth/me', { timeout: 10000 }); }
    catch (verificationError) {
      if (verificationError?.response?.status === 401) return;
    }
    throw error;
  }
}
export function logoutFeedback(error) {
  if (error?.response?.data?.error?.code === 'CSRF_INVALID') return 'Your request could not be verified. Refresh the page and try again.';
  if (error?.code === 'ECONNABORTED' || error?.code === 'ETIMEDOUT') return 'Sign-out timed out. Please try again.';
  if (!error?.response) return 'Unable to confirm sign-out. Check your connection and try again.';
  return 'Unable to sign out. Please try again.';
}
