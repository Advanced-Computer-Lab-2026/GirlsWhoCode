// Watch only changes that can alter probation eligibility. Replacement/import
// writes may omit updateDescription, so always recheck those documents.
export function affectsProbationEligibility(change) {
  if (['insert', 'replace'].includes(change.operationType)) return true;
  if (change.operationType !== 'update') return false;
  const description = change.updateDescription || {};
  const fields = [...Object.keys(description.updatedFields || {}),
    ...(description.removedFields || []),
    ...(description.truncatedArrays || []).map(array => array.field)];
  return fields.some(field => ['academicStandingHistory', 'academicStanding', 'studentType', 'enrollmentStatus', 'userId']
    .includes(field.split('.')[0]));
}

// Serialize checks and retain requests arriving during a running check.
export function createProbationCheckQueue(run, onError) {
  let running = null;
  let pending = false;
  let stopped = false;
  function request() {
    if (stopped) return Promise.resolve();
    pending = true;
    if (!running) {
      running = Promise.resolve().then(async () => {
        while (pending && !stopped) {
          pending = false;
          try { await run(); } catch (error) { onError(error); }
        }
      }).finally(() => { running = null; });
    }
    return running;
  }
  return { request, stop() { stopped = true; pending = false; } };
}
