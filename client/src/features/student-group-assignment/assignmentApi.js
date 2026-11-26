import { getStudent, listStudents, getStudentDirectoryOptions } from '../../api/students.js';
import { getStandardScheduleTemplates } from '../../api/standardScheduleTemplates.js';
import { assignStandardSchedule, getStandardScheduleAvailability, getStandardScheduleStatuses } from '../../api/studentGroupAssignments.js';
import { compatibilityIssues, scheduleEligibilityIssue, templateFingerprint } from './assignmentWorkflow.js';

export const loadAssignmentOptions = (_key, signal) => getStudentDirectoryOptions({ signal });
export function loadAssignmentAvailability(key, signal) {
  const [, termId, major, semester] = JSON.parse(key);
  return getStandardScheduleAvailability({ termId, major, semester }, signal);
}
export function loadAssignmentGroupAvailability(key, signal) {
  const [, termId, major, semester, groupId] = JSON.parse(key);
  return getStandardScheduleAvailability({ termId, major, semester, groupId }, signal);
}

export async function loadAssignmentStudents(key, signal) {
  // Mode and template scope the client request. The directory accepts only roster filters.
  const { termId, search, major, currentSemester, page } = JSON.parse(key);
  const filters = { search, major, currentSemester, page };
  const directory = await listStudents({ ...filters, studentType: 'NORMAL', pageSize: 20 }, { signal });
  if (!termId) return directory;
  const statuses = await getStandardScheduleStatuses(termId, directory.data.map(student => student.id), signal);
  return { ...directory, data: directory.data.map(student => ({ ...student, termAssignment: statuses.get(student.id) })) };
}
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
export async function preflightAssignment(snapshot, signal, { verifyRevision = false } = {}) {
  const templates = await loadAssignmentTemplates(snapshot.termId, signal);
  const template = templates.find(item => String(item._id ?? item.id) === snapshot.templateId);
  if (!template || templateFingerprint(template) !== snapshot.fingerprint) throw new Error('The selected group has changed or is no longer available. Review the group again.');
  const statuses = await getStandardScheduleStatuses(snapshot.termId, snapshot.students.map(student => student.id), signal);
  const checked = [];
  // Keep maximum-size selections within the preflight timeout without flooding the directory.
  for (let offset = 0; offset < snapshot.students.length; offset += 10) {
    const batch = snapshot.students.slice(offset, offset + 10);
    checked.push(...await Promise.all(batch.map(async selected => {
      let student;
      try {
        student = (await getStudent(selected.id, { signal })).data;
      } catch (error) {
        if (error?.response?.status !== 404) throw error;
        return { id: selected.id, message: `${selected.studentNumber}: Student record is no longer available.` };
      }
      const issues = compatibilityIssues(student, template, snapshot);
      const status = statuses.get(selected.id);
      const issue = scheduleEligibilityIssue(status, snapshot.mode, snapshot.templateId);
      if (issue) issues.push(issue);
      if (verifyRevision && !issue && status.revision !== selected.termAssignment?.revision) {
        issues.push('The current schedule changed. Review the student again.');
      }
      return issues.length
        ? { id: selected.id, message: `${selected.studentNumber}: ${issues.join(' ')}` }
        : { student: Object.freeze({ ...selected, termAssignment: Object.freeze(status) }) };
    })));
  }
  const problems = checked.filter(result => result.message);
  if (problems.length) {
    throw Object.assign(new Error(problems.map(problem => problem.message).join(' ')), { problems });
  }
  return Object.freeze({ ...snapshot, students: Object.freeze(checked.map(result => result.student)) });
}
export async function sendAssignment(studentId, termId, templateId, operation = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 45000);
  try { return (await assignStandardSchedule(studentId, termId, templateId, { ...operation, signal: controller.signal })).data; }
  finally { clearTimeout(timer); }
}
