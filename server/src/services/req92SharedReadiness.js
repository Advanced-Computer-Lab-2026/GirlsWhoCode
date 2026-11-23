// Pure presentation of shared-runtime readiness. Execution remains guarded by
// the backend confirm service and the approved, transactional billing adapter.
export function sharedDeferralReadiness(data, { payLater = false } = {}) {
  const reasons = Array.isArray(data.blockingReasons) ? data.blockingReasons : [];
  const remaining = reasons.filter(reason => reason.code !== 'DEFERRAL_EXECUTION_NOT_ENABLED');
  const eligible = (data.status === 'READY' || data.status === 'BLOCKED')
    && data.installmentAvailable === true && remaining.length === 0;
  const ready = payLater === true && eligible;
  return {
    ...data,
    status: ready ? 'READY' : data.status === 'READY' ? 'BLOCKED' : data.status,
    confirmationEnabled: payLater === true,
    readyForConfirmation: ready,
    blockingReasons: ready ? [] : !payLater && eligible && !reasons.some(reason => reason.code === 'DEFERRAL_EXECUTION_NOT_ENABLED')
      ? [...reasons, { code: 'DEFERRAL_EXECUTION_NOT_ENABLED', message: 'Installment posting is not available on this server.' }]
      : reasons,
  };
}
