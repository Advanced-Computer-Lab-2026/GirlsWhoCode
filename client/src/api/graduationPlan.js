import api from '../lib/api.js';

export async function getGraduationPlan(studentId, options = {}) {
    const response = await api.get(`/advising-students/${encodeURIComponent(studentId)}/graduation-plan`, options);
    return response.data?.data;
}

export async function saveGraduationPlan(studentId, { courseAssignments, isDraft = true }, options = {}) {
    const response = await api.post(
        `/advising-students/${encodeURIComponent(studentId)}/graduation-plan`,
        { courseAssignments, isDraft },
        options
    );
    return response.data;
}

export async function deleteGraduationPlan(studentId, options = {}) {
    const response = await api.delete(`/advising-students/${encodeURIComponent(studentId)}/graduation-plan`, options);
    return response.data?.data;
}

export async function getSubmittedGraduationPlans(params = {}, options = {}) {
    const response = await api.get('/advising-students/graduation-plans/submitted', {
        ...options,
        params,
    });
    return response.data?.data || [];
}

export async function getSubmittedGraduationPlanById(planId, options = {}) {
    const response = await api.get(`/advising-students/graduation-plans/${encodeURIComponent(planId)}`, options);
    return response.data?.data;
}

export async function decideSubmittedGraduationPlan(planId, { decision, responseNote }, options = {}) {
    const response = await api.post(
        `/advising-students/graduation-plans/${encodeURIComponent(planId)}/decision`,
        { decision, responseNote },
        options
    );
    return response.data;
}
