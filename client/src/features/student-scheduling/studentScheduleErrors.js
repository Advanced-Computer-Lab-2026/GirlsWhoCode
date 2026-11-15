// Student-facing errors should be actionable and must not display arbitrary server internals.
function source(error) {
  let current = error;
  for (let i = 0; i < 3 && current; i += 1) {
    if (current.response?.status || current.code || current.name === 'AbortError') return current;
    current = current.cause;
  }
  return error || {};
}

export function isCancelled(error) {
  const cause = source(error);
  return cause.name === 'AbortError' || cause.code === 'ERR_CANCELED';
}

export function classifyStudentError(error) {
  const cause = source(error);
  const status = cause.response?.status;
  const code = cause.response?.data?.error?.code;
  if (status === 401) return 'auth';
  if (code === 'OAUTH_SCOPE_MISSING' || code === 'OAUTH_REFRESH_TOKEN_MISSING' ||
      cause.response?.data?.connectionStatus === 'REAUTH_REQUIRED') return 'reauthorize';
  if (cause.code === 'ECONNABORTED' || cause.code === 'ETIMEDOUT' || cause.name === 'TimeoutError') return 'timeout';
  if (cause.code === 'ERR_NETWORK' || (cause.request && !cause.response)) return 'network';
  if (status === 409) return 'conflict';
  if (status === 403) return 'forbidden';
  if (status === 400 || status === 422) return 'invalid';
  if (status >= 500) return 'server';
  return 'unknown';
}

export function describeStudentError(error, action = 'load') {
  switch (classifyStudentError(error)) {
    case 'auth': return 'Your session has expired. Sign in again to continue.';
    case 'reauthorize': return 'Google Calendar needs permission again. Reconnect your Google account.';
    case 'timeout': return `This is taking longer than expected. We couldn’t confirm whether the ${action} completed. Check the current status before trying again.`;
    case 'network': return 'We couldn’t reach the server. Check your internet connection and try again.';
    case 'conflict': return 'This information has changed since you opened it. Refresh and check its latest status before trying again.';
    case 'forbidden': return 'This action is no longer available for your current schedule or account.';
    case 'invalid': return 'Some information could not be accepted. Review your selection and try again.';
    case 'server': return 'The service is temporarily unavailable. Please try again later.';
    default: return 'Something went wrong. Please try again.';
  }
}

// Some failures can occur after a write succeeded remotely. Never promise a failed write.
export function describeStudentWriteError(error, action = 'request') {
  const kind = classifyStudentError(error);
  if (kind === 'timeout' || kind === 'network') {
    return `We couldn’t confirm the ${action}. Check the latest status before submitting again so you don’t create duplicates.`;
  }
  return describeStudentError(error, action);
}
