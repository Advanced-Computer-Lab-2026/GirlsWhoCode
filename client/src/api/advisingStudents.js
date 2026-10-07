import http from './http.js';

export async function listAdvisingStudents(criteria, { signal } = {}) {
    const { workflowStatus, ...rest } = criteria;
    const params = Object.fromEntries(Object.entries({ ...rest, scheduleStatus: workflowStatus }).filter(([, value]) => value !== '' && value !== undefined));
    return (await http.get('/advising-students', { params, signal })).data;
}
export async function getAdvisingStudent(studentId, { signal } = {}) {
    return (await http.get(`/advising-students/${encodeURIComponent(studentId)}`, { signal })).data;
}
export async function getAdvisingDirectoryOptions({ signal } = {}) {
    return (await http.get('/advising-students/filter-options', { signal })).data;
}
export async function getAcademicHistory(studentId, { signal } = {}) {
    return (await http.get(`/advising-students/${encodeURIComponent(studentId)}/academic-history`, { signal })).data;
}
export async function getTranscript(studentId, academicYear, { signal } = {}) {
    return (await http.get(`/advising-students/${encodeURIComponent(studentId)}/transcript`, { params: { academicYear }, signal })).data;
}
export function toDirectoryView(student) {
    return { ...student, advisorName: student.assignedAdvisor?.fullName, workflowStatus: student.scheduleStatus, workflowLastUpdatedAt: student.workflowUpdatedAt };
}
export async function getMyAssignedAdvisor({ signal } = {}) {
    return (
        await http.get('/advising-students/me/advisor', { signal })
    ).data;
}