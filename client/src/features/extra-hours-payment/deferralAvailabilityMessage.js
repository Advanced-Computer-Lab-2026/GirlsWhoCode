export function deferralAvailabilityMessage(data) {
  if (!data?.installmentAvailable) return 'There is no eligible upcoming installment for this request. Contact student finance if you believe this is incorrect.';
  if (data.confirmationEnabled === false || data.blockingReasons?.some(reason => reason.code === 'DEFERRAL_EXECUTION_NOT_ENABLED')) {
    return 'Your next installment was found, but the university payment service is not accepting deferrals right now. Please contact student finance.';
  }
  const blocker = data.blockingReasons?.find(reason => reason.code !== 'NEXT_INSTALLMENT_CONTRACT_UNCONFIRMED');
  return blocker?.message || 'The installment was found, but this request is not ready to be deferred. Please refresh or contact student finance.';
}
