export const displayStatus = value => value ? value.replaceAll('_', ' ').replace(/^./, c => c.toUpperCase()) : 'Not chosen';
export const money = piasters => piasters == null ? '—' : new Intl.NumberFormat('en-EG', { style: 'currency', currency: 'EGP' }).format(piasters / 100);
export const cairoDate = value => value ? new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Africa/Cairo' }).format(new Date(value)) : '—';
export const errorMessage = error => {
  const apiError = error.response?.data?.error;
  if (['PLAN_APPLICABILITY_UNCONFIRMED', 'GRADUATION_EXCEPTION_UNCONFIRMED'].includes(apiError?.code)) {
    return 'Requests for more than three extra hours need graduation eligibility confirmation. Contact the Coordinator before submitting this request.';
  }
  const message = apiError?.message ?? error.message ?? 'The request could not be completed.';
  const details = Array.isArray(apiError?.details) ? apiError.details
    .filter(detail => typeof detail.message === 'string').map(detail => detail.message) : [];
  return [message, ...new Set(details)].join(' ');
};

export const submissionErrorMessage = error => {
  const message = errorMessage(error);
  if (!error.response || error.response.status >= 500) {
    const explanation = message === 'An unexpected error occurred.'
      ? 'The server could not complete the request.' : message;
    return `${explanation} Submission could not be confirmed. Check your requests before submitting again to avoid a duplicate.`;
  }
  return message;
};
export const fieldClass = 'w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus-visible:outline-2 focus-visible:outline-ring disabled:opacity-50';
