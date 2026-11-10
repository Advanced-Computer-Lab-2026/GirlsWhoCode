import api from '../lib/api.js';

export async function getExitExamRequests(studentId = null, params = {}, options = {}) {
    const url = studentId
        ? `/advising-students/${encodeURIComponent(studentId)}/exit-exam-requests`
        : '/advising-students/exit-exam-requests';

    const response = await api.get(url, { ...options, params });
    return response.data?.data || [];
}

export async function requestExitExam(studentId, { courseId, reason }, options = {}) {
    const response = await api.post(
        `/advising-students/${encodeURIComponent(studentId)}/exit-exam-requests`,
        { courseId, reason },
        options
    );
    return response.data;
}

export async function decideExitExamRequest(requestId, { decision, responseNote }, options = {}) {
    const response = await api.patch(
        `/advising-students/exit-exam-requests/${encodeURIComponent(requestId)}/decision`,
        { decision, responseNote },
        options
    );
    return response.data;
}
