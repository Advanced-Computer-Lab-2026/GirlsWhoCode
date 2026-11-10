export function canConfirmReq92Demo(env, eligibility) {
  return env?.DEV === true && env.MODE === 'req92-demo'
    && eligibility?.demoExecutionEnabled === true && eligibility.readyForConfirmation === true
    && eligibility.status === 'READY' && eligibility.installmentAvailable === true;
}

// Normal frontend readiness comes from the guarded normal backend, not a build
// flag. The POST endpoint independently enforces activation and all eligibility.
export function canConfirmReq92(eligibility) {
  return eligibility?.confirmationEnabled === true && eligibility.readyForConfirmation === true
    && eligibility.status === 'READY' && eligibility.installmentAvailable === true;
}
