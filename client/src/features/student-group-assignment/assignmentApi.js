import { getStudent, listStudents, getStudentDirectoryOptions } from '../../api/students.js';
import { getStandardScheduleTemplates } from '../../api/standardScheduleTemplates.js';
import { assignStandardSchedule } from '../../api/studentGroupAssignments.js';
import { compatibilityIssues, templateFingerprint } from './assignmentWorkflow.js';

export const loadAssignmentOptions = (_key, signal) => getStudentDirectoryOptions({ signal });
export const loadAssignmentStudents = (key, signal) => listStudents({ ...JSON.parse(key), studentType: 'NORMAL', pageSize: 20 }, { signal });
export async function loadAssignmentTemplates(termId, signal) {
  const templates = [];
  let page = 1;
  let totalPages;
  do {
    const response = await getStandardScheduleTemplates(termId, page, 100, { signal });
    if (!Array.isArray(response.data)) throw new Error('Published group data could not be read. Retry loading groups.');
    templates.push(...response.data);
    totalPages = response.meta?.totalPages ?? 1;
    if (totalPages > 1000) throw new Error('Too many group pages were returned. Contact support.');
    page++;
  } while (page <= totalPages && !signal?.aborted);
  return templates;
}
export async function preflightAssignment(snapshot, signal) {
  const templates = await loadAssignmentTemplates(snapshot.termId, signal);
  const template = templates.find(item => String(item._id ?? item.id) === snapshot.templateId);
  if (!template || templateFingerprint(template) !== snapshot.fingerprint) throw new Error('The selected group has changed or is no longer available. Review the group again.');
  for (const selected of snapshot.students) {
    const student = (await getStudent(selected.id, { signal })).data;
    const issues = compatibilityIssues(student, template, snapshot);
    if (issues.length) throw new Error(`${selected.studentNumber}: ${issues.join(' ')}`);
  }
  return true;
}
export async function sendAssignment(studentId, termId, templateId) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 45000);
  try { return (await assignStandardSchedule(studentId, termId, templateId, { signal: controller.signal })).data; }
  finally { clearTimeout(timer); }
}
