import { requestDestination } from './coordinatorNavigation.js';

export function orderWorkloadGroups(items = []) {
  return [...items].sort((a, b) => b.pendingRequestCount - a.pendingRequestCount || b.studentCount - a.studentCount || String(a.key).localeCompare(String(b.key)));
}

export function canDrillIntoGroup(dimension, key) {
  if (dimension === 'advisorId') return /^[a-f\d]{24}$/i.test(key);
  if (dimension === 'studentType') return ['NORMAL', 'ADVISING'].includes(key);
  return ['group_swap', 'slot_change', 'extra_hours', 'mandatory_course_removal', 'exit_exam'].includes(key);
}

export function nextWorkflowAction(student) {
  const outstanding = (student.requests ?? []).filter(request => request.isPending === true);
  const count = student.pendingRequestCount ?? outstanding.length;
  if (count > 0 && outstanding.length === 1) {
    const destination = requestDestination(outstanding[0], student.id);
    if (destination) return { ...destination, count, kind: 'destination' };
  }
  return { count, kind: count > 0 && outstanding.length ? 'requests' : 'profile', label: count > 0 ? 'Review workflow' : 'View workflow' };
}
