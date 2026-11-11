// Requirement 80: validation gate shared by the transition service and tests.
// The validator separately verifies the DRAFT state and staff access.
function fail(code, message, details) {
  throw Object.assign(new Error(message), { status: 409, code, ...(details ? { details } : {}) });
}

export function assertDraftCanBeMarkedReady(validation) {
  if (validation.valid && validation.courseAssignmentCount === 0) {
    fail('EMPTY_SCHEDULE', 'Add at least one course and its required slots before marking the schedule ready.');
  }
  if (!validation.valid) {
    fail('DRAFT_VALIDATION_FAILED', 'Resolve all draft validation issues before marking the schedule ready.', {
      issueCount: validation.issueCount,
      issues: validation.issues,
    });
  }
}
