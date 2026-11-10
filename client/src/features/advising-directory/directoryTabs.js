/**
 * Requirement 52 directory views. These are student filters, not request queues.
 * Individual mandatory-course removal decisions remain coordinator-only.
 */
export const directoryTabViews = Object.freeze([
  { id: 'all', label: 'Directory', pendingRequestType: '' },
  { id: 'requests', label: 'With requests', pendingRequestType: 'any' },
  { id: 'removals', label: 'Removal requests', pendingRequestType: 'mandatory_course_removal' },
]);

export function activeDirectoryTab(pendingRequestType = '') {
  if (pendingRequestType === 'mandatory_course_removal') return 'removals';
  return pendingRequestType ? 'requests' : 'all';
}
