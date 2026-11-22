import http from './http.js';


export async function listAdvisingStudents(criteria, { signal } = {}) {
  const { workflowStatus, ...rest } = criteria;

  const filters = {
    ...rest,
    scheduleStatus: workflowStatus,
  };

  const params = new URLSearchParams();

  Object.entries(filters).forEach(([key, value]) => {
    if (Array.isArray(value)) {
      value
        .filter((item) => item !== '' && item != null)
        .forEach((item) => {
          params.append(key, String(item));
        });
    } else if (value !== '' && value != null) {
      params.set(key, String(value));
    }
  });

  return (
    await http.get('/advising-students', {
      params,
      signal,
    })
  ).data;
}

export async function listMyAdvisorAttention(page = 1, { signal } = {}) {
    return (await http.get('/advising-students/attention', { params: { page }, signal })).data;
}
export async function getAdvisingStudent(studentId, { signal } = {}) {
    return (await http.get(`/advising-students/${encodeURIComponent(studentId)}`, { signal })).data;
}
export async function getAdvisingDirectoryOptions({ signal } = {}) {
    return (await http.get('/advising-students/filter-options', { signal })).data;
}
export async function getAcademicHistory(studentId, { signal, termId, overview } = {}) {
    return (await http.get(`/advising-students/${encodeURIComponent(studentId)}/academic-history`, { params: { termId, ...(overview ? { overview: 'true' } : {}) }, signal })).data;
}
export async function getTranscript(studentId, academicYear, { signal } = {}) {
    return (await http.get(`/advising-students/${encodeURIComponent(studentId)}/transcript`, { params: { academicYear }, signal })).data;
}
export function toDirectoryView(student) {
    return { ...student, advisorName: student.assignedAdvisor?.fullName, workflowStatus: student.scheduleStatus, workflowLastUpdatedAt: student.workflowUpdatedAt };
}
export async function downloadTranscript(studentId, academicYear) {
    try {
        return (await http.get(`/advising-students/${encodeURIComponent(studentId)}/transcript/pdf`, { params: { academicYear }, responseType: 'blob' })).data;
    } catch (error) {
        if (error.response?.data instanceof Blob) {
            try { error.response.data = JSON.parse(await error.response.data.text()); } catch { /* Preserve the original HTTP error. */ }
        }
        throw error;
    }
}

export async function getMyAssignedAdvisor({ signal } = {}) {
    return (
        await http.get('/advising-students/me/advisor', { signal })
    ).data;
}
