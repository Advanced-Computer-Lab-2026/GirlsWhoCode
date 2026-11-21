const messages = {
  ADVISING_DRAFT_REQUIRED: 'This term has no advising draft. Open Schedule Review and create one.',
  DRAFT_NOT_EDITABLE: 'This schedule is locked for editing. Open Review to check its status. If it is processed, reopen it before editing.',
  SLOT_FULL: 'A selected slot is full. Refresh available slots and choose one with a free seat.',
  CAPACITY_CHANGED: 'Seat availability changed. Refresh available slots and check the remaining seats.',
  DUPLICATE_SLOT: 'Select each slot only once.',
  INVALID_SLOT: 'Select a slot from the current course offering.',
  COURSE_ALREADY_REQUESTED: 'A selected course is already included in an extra-hours request for this term. Remove it or open the existing request.',
  REQUEST_NOT_PENDING: 'This request is no longer pending. Reload its details to see the latest status.',
  PENDING_SLOT_CHANGE_REQUESTS: 'Resolve this student’s pending slot-change requests before processing the schedule.',
  REOPENING_REASON_REQUIRED: 'Enter a reason for reopening this schedule.',
};

export function advisingErrorMessage(error, fallback) {
  const code = error?.response?.data?.error?.code ?? error?.code;
  return messages[code] ?? fallback;
}
