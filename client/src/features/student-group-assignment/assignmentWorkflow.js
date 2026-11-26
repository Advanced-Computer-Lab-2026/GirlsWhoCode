export const MAX_SELECTION = 100;
export function readAssignmentCriteria(params) {
  const id = value => /^[a-f\d]{24}$/i.test(value ?? '') ? value : '';
  const page = Number(params.get('page'));
  return { mode: params.get('mode') === 'reassign' ? 'reassign' : 'assign', termId: id(params.get('termId')), major: (params.get('major') ?? '').slice(0, 100), semester: /^[1-9]\d*$/.test(params.get('semester') ?? '') ? params.get('semester') : '', search: (params.get('search') ?? '').slice(0, 200), page: Number.isSafeInteger(page) && page > 0 && page <= 1000000 ? page : 1, groupId: id(params.get('groupId')) };
}
export function contextKey(context) { return JSON.stringify([context.mode, context.termId, context.major, String(context.semester)]); }
export function compatibilityIssues(student, template, context) {
  const issues = [];
  if (student.studentType !== 'NORMAL') issues.push('Only Normal Students can receive a standard group.');
  if (student.major !== context.major) issues.push('Student major differs from the selected major.');
  if (Number(student.currentSemester) !== Number(context.semester)) issues.push('Student semester differs from the selected semester.');
  if (!template) issues.push('Choose a published group.');
  else {
    if (template.publicationStatus !== 'PUBLISHED') issues.push('This group is no longer published.');
    if (String(template.academicTermId?._id ?? template.academicTermId) !== context.termId) issues.push('Group belongs to a different academic term.');
    if (template.major !== student.major) issues.push('Group major does not match the student.');
    if (Number(template.semester) !== Number(student.currentSemester)) issues.push('Group semester does not match the student.');
  }
  return [...new Set(issues)];
}
export function scheduleEligibilityIssue(status, mode, templateId) {
  if (!status) return 'Term assignment status could not be verified.';
  if (status.type !== null && status.type !== 'STANDARD') return 'Student has a non-standard schedule for this term.';
  if (mode === 'assign' && status.type === 'STANDARD') return 'Student already has a standard schedule. Use Reassign Schedule.';
  if (mode === 'reassign' && status.type === null) return 'Student has no standard schedule. Use Assign Schedule.';
  if (mode === 'reassign' && status.templateId === templateId) {
    return 'Student is already in the selected group.';
  }
  return '';
}

export function templateFingerprint(template) {
  return JSON.stringify([String(template._id ?? template.id), String(template.academicTermId?._id ?? template.academicTermId), template.major, Number(template.semester), template.studyGroupNumber, template.publicationStatus, template.updatedAt, template.courseAssignments]);
}
export function freezeOperation(context, term, template, students) {
  if (!students.length || students.length > MAX_SELECTION) throw new Error('Select between 1 and 100 students.');
  if (new Set(students.map(student => student.id)).size !== students.length) throw new Error('The selection contains duplicate students.');
  for (const student of students) {
    const issues = compatibilityIssues(student, template, context);
    if (issues.length) throw new Error(`${student.studentNumber}: ${issues.join(' ')}`);
  }
  const snapshot = structuredClone({ operationId: crypto.randomUUID(), mode: context.mode, termId: context.termId, major: context.major, semester: context.semester, termLabel: `${term.academicYear} · ${term.season}`, templateId: String(template._id ?? template.id), groupNumber: template.studyGroupNumber, fingerprint: templateFingerprint(template), templateUpdatedAt: template.updatedAt ? new Date(template.updatedAt).toISOString() : undefined, students, createdAt: new Date().toISOString() });
  const freeze = object => { Object.values(object).forEach(value => { if (value && typeof value === 'object') freeze(value); }); return Object.freeze(object); };
  return freeze(snapshot);
}
export function outcomeForError(error) {
  const status = error?.response?.status;
  return status >= 400 && status < 500 && status !== 408 ? 'failed' : 'uncertain';
}
export function assignmentError(error) { return error?.response?.data?.error?.message ?? error?.message ?? 'The request could not be completed.'; }
export function recoverReceipt(receipt) {
  const snapshot = receipt?.snapshot;
  const id = value => typeof value === 'string' && /^[a-f\d]{24}$/i.test(value);
  const studentValid = student => id(student?.id) && typeof student.fullName === 'string' && typeof student.studentNumber === 'string';
  const statuses = ['pending', 'sending', 'success', 'failed', 'uncertain', 'not_attempted'];
  if (typeof snapshot?.operationId !== 'string' || !id(snapshot.termId) || !id(snapshot.templateId)
    || !['assign', 'reassign'].includes(snapshot.mode) || typeof snapshot.termLabel !== 'string'
    || !Array.isArray(snapshot.students) || !snapshot.students.length || snapshot.students.length > MAX_SELECTION
    || !snapshot.students.every(studentValid) || !Array.isArray(receipt.results)
    || receipt.results.length !== snapshot.students.length
    || !receipt.results.every((result, index) => studentValid(result?.student) && result.student.id === snapshot.students[index].id && statuses.includes(result.status) && typeof result.message === 'string')) return null;
  return { ...receipt, interrupted: Boolean(receipt.inProgress), inProgress: false, results: receipt.results.map(result => result.status === 'sending' ? { ...result, status: 'uncertain', message: 'This request was interrupted. Verify the current schedule before attempting another assignment.' } : result.status === 'pending' ? { ...result, status: 'not_attempted', message: 'Not attempted after the operation was interrupted.' } : result) };
}
// No application retries. The API guards the reviewed schedule revision, but
// an interrupted response still needs verification before another operation.
export async function runAssignmentBatch(snapshot, { assign, publish, shouldContinue = () => true }) {
  const results = snapshot.students.map(student => ({ student, status: 'pending', message: 'Waiting to be processed.' }));
  let receiptProblem = false;
  for (let index = 0; index < results.length; index++) {
    if (!shouldContinue()) break;
    const student = results[index].student;
    results[index] = { student, status: 'sending', message: 'Sending assignment…' };
    // Persist the sending marker before calling a non-idempotent endpoint.
    try { await publish(structuredClone(results)); }
    catch { results[index] = { student, status: 'not_attempted', message: 'The operation receipt could not be saved. No request was sent for this student.' }; receiptProblem = true; break; }
    let authorizationFailed = false;
    try {
      const result = await assign(student.id, snapshot.termId, snapshot.templateId, { mode: snapshot.mode, expectedRevision: student.termAssignment?.revision, templateUpdatedAt: snapshot.templateUpdatedAt });
      if (String(result?.studentId) !== student.id || String(result?.academicTermId) !== snapshot.termId || String(result?.standardTemplateId) !== snapshot.templateId || result?.state !== 'PROCESSED') {
        results[index] = { student, status: 'uncertain', message: 'The server response did not confirm this assignment. Verify the current schedule.' };
      } else results[index] = { student, status: 'success', message: 'Processed schedule confirmed.', version: result.version, groupNumber: result.studyGroupNumber };
    } catch (error) {
      results[index] = { student, status: outcomeForError(error), message: assignmentError(error) };
      authorizationFailed = [401, 403].includes(error?.response?.status);
    }
    try { await publish(structuredClone(results)); } catch { receiptProblem = true; break; }
    if (results[index].status === 'uncertain') break;
    // Authentication failures require a fresh sign-in before any further action.
    if (authorizationFailed || !shouldContinue()) break;
  }
  return { results: results.map(result => result.status === 'pending' ? { ...result, status: 'not_attempted', message: 'Not attempted. Review the completed results before starting another operation.' } : result), receiptProblem };
}
