export function canConfirmReq92Demo(env, eligibility) {
  return env?.DEV === true && env.MODE === 'req92-demo'
    && eligibility?.demoExecutionEnabled === true && eligibility.readyForConfirmation === true
    && eligibility.status === 'READY' && eligibility.installmentAvailable === true;
}
