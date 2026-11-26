import { recoverReceipt } from './assignmentWorkflow.js';

const assignmentPath = '/coordinator/student-group-assignment';

export function assignmentReceiptKey(user) {
  return user?.role === 'COORDINATOR' && user.gucEmail
    ? `guc-standard-assignment:${user.gucEmail}`
    : null;
}

export function readAssignmentReceipt(key) {
  if (!key) return null;
  try {
    return recoverReceipt(JSON.parse(sessionStorage.getItem(key)));
  } catch {
    return null;
  }
}

export function assignmentReceiptReturn(user, studentId, state) {
  if (!state?.assignmentReceiptId) return null;
  const receipt = readAssignmentReceipt(assignmentReceiptKey(user));
  if (receipt?.snapshot.operationId !== state.assignmentReceiptId
    || !receipt.results.some(result => result.student.id === studentId)) return null;
  const target = state.assignmentReceiptReturn;
  return typeof target === 'string' && (target === assignmentPath || target.startsWith(assignmentPath + '?'))
    ? target
    : assignmentPath;
}
