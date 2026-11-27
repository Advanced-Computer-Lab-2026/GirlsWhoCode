
import api from '../lib/api.js';
import { notifyStudentWorkflowUpdated } from './studentWorkflowUpdates.js';

export async function getStudentSchedule(
  studentId,
  termId,
  { signal } = {},
) {
  const response = await api.get(
    `/students/${encodeURIComponent(studentId)}/schedule`,
    { params: { termId }, signal, timeout: 15000 },
  );

  return response.data.data;
}

export async function getEligibleSwapGroups(
  studentId,
  termId,
  { signal } = {},
) {
  const response = await api.get(
    `/students/${encodeURIComponent(studentId)}/eligible-swap-groups`,
    { params: { termId }, signal },
  );

  return response.data.data;
}

export async function getMandatoryCourseCandidates(
  studentId,
  termId,
  { signal } = {},
) {
  const response = await api.get(
    `/students/${encodeURIComponent(studentId)}/mandatory-course-candidates`,
    { params: { termId }, signal },
  );

  return response.data.data;
}

export async function getStudentPreferences(
  studentId,
  termId,
  { signal } = {},
) {
  const response = await api.get(
    `/students/${encodeURIComponent(studentId)}/scheduling-preferences`,
    {
      params: { termId },
      signal,
    },
  );

  return response.data;
}

export async function updateStudentPreferences(
  studentId,
  preferences,
) {
  const response = await api.put(
    `/students/${encodeURIComponent(studentId)}/scheduling-preferences`,
    preferences,
  );

  return response.data;
}

export async function createAdvisingDraft(studentId, termId) {
  const response = await api.post(
    `/students/${encodeURIComponent(studentId)}/advising-drafts`,
    { termId },
  );
  notifyStudentWorkflowUpdated();
  return response.data.data;
}

export async function getAdvisingEligibleCourses(studentId, termId, { signal } = {}) {
  const response = await api.get(`/students/${encodeURIComponent(studentId)}/eligible-courses`, {
    params: { termId }, signal,
  });
  return response.data.data;
}

export async function getAdvisingEligibleCoursesPreview(studentId, termId, { signal } = {}) {
  const response = await api.get(`/students/${encodeURIComponent(studentId)}/eligible-courses/preview`, {
    params: { termId }, signal,
  });
  return response.data.data;
}

export async function addEligibleCourseToDraft(studentId, termId, offeringId) {
  const response = await api.post(`/students/${encodeURIComponent(studentId)}/advising-draft-courses`, {
    termId, offeringId,
  });
  return response.data.data;
}

export async function removeNonMandatoryCourseFromDraft(studentId, termId, offeringId) {
  const response = await api.delete(
    `/students/${encodeURIComponent(studentId)}/advising-draft-courses/${encodeURIComponent(offeringId)}`,
    { data: { termId } },
  );
  return response.data.data;
}

export async function getAdvisingCreditHours(studentId, termId, { signal } = {}) {
  const response = await api.get(`/students/${encodeURIComponent(studentId)}/advising-credit-hours`, {
    params: { termId }, signal,
  });
  return response.data.data;
}

export async function getAdvisingAvailableSlots(studentId, offeringId, termId, { signal } = {}) {
  const response = await api.get(
    `/students/${encodeURIComponent(studentId)}/eligible-courses/${encodeURIComponent(offeringId)}/slots`,
    { params: { termId }, signal },
  );
  return response.data.data;
}
export async function getEligibleSwapRequests(
  termId,
  { signal } = {},
) {
  const response = await api.get(
    '/swap-requests/eligible',
    {
      params: { termId },
      signal,
    },
  );

  return response.data.data;
}
export async function completeSwapRequest(requestId) {
  const response = await api.post(
    `/swap-requests/${encodeURIComponent(requestId)}/complete`,
    {},
  );

  notifyStudentWorkflowUpdated();
  return response.data.data;
}
export async function submitSwapRequest(
  termId,
  desiredTemplateIds,
) {
  const response = await api.post(
    '/swap-requests',
    {
      termId,
      desiredTemplateIds,
    },
  );

  notifyStudentWorkflowUpdated();
  return response.data.data;
}
export async function getMySwapRequests(
  termId,
  { signal } = {},
) {
  const response = await api.get(
    '/swap-requests/mine',
    {
      params: { termId },
      signal,
    },
  );

  return response.data.data;
}

export async function withdrawSwapRequest(requestId) {
  const response = await api.post(`/swap-requests/${encodeURIComponent(requestId)}/withdraw`);
  notifyStudentWorkflowUpdated();
  return response.data.data;
}


export async function selectMandatoryCourse(
  studentId,
  termId,
  offeringId
) {
  const response = await api.post(
    `/students/${encodeURIComponent(studentId)}/mandatory-course-selections`,
    {
      termId,
      offeringId,
    }
  );

  return response.data.data;
}

export async function submitMandatoryRemovalRequest(
  studentId,
  {
    termId,
    courseId,
    reasonCode,
    reason,
  }
) {
  const response = await api.post(
    `/students/${encodeURIComponent(studentId)}/mandatory-course-removal-requests`,
    {
      termId,
      courseId,
      reasonCode,
      reason,
    }
  );

  return response.data.data;
}
