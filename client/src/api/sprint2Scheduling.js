import http from './http.js';
import { notifyStudentWorkflowUpdated } from './studentWorkflowUpdates.js';

async function request(method, path, body, signal) {
  try { return (await http.request({ method, url: path, ...(body ? { data: body } : {}), signal })).data; }
  catch (error) {
    if (signal?.aborted || error.code === 'ERR_CANCELED') throw error;
    throw { status: error.response?.status, code: error.response?.data?.error?.code ?? 'REQUEST_FAILED',
      message: error.response?.data?.error?.message ?? 'The server could not complete this request.',
      details: error.response?.data?.error?.details };
  }
}
export const duplicateOfferings = (body, { signal } = {}) => request('POST', '/course-offerings/duplicate', body, signal);
export const getDraftSlotOptions = (studentId, termId, { signal } = {}) => request('GET',
  `/students/${encodeURIComponent(studentId)}/draft-slot-assignments?${new URLSearchParams({ termId })}`, null, signal);
export const assignDraftSlots = (studentId, termId, offeringId, body, { signal } = {}) => request('POST',
  `/students/${encodeURIComponent(studentId)}/draft-slot-assignments/${encodeURIComponent(offeringId)}?${new URLSearchParams({ termId })}`, body, signal);
export const changeDraftSlotGroup = (studentId, termId, offeringId, body, { signal } = {}) => request('PATCH',
  `/students/${encodeURIComponent(studentId)}/draft-slot-assignments/${encodeURIComponent(offeringId)}/change-group?${new URLSearchParams({ termId })}`, body, signal);
export const removeDraftSlotGroup = (studentId, termId, offeringId, body, { signal } = {}) => request('DELETE',
  `/students/${encodeURIComponent(studentId)}/draft-slot-assignments/${encodeURIComponent(offeringId)}/group?${new URLSearchParams({ termId })}`, body, signal);
export const previewOfferingDuplication = ({ sourceTermId, targetTermId, offeringIds }, { signal } = {}) => request('GET',
  `/course-offerings/duplication-preview?${new URLSearchParams({ sourceTermId, targetTermId, offeringIds: offeringIds.join(',') })}`, null, signal);

export const validateDraftSchedule = (studentId, termId, { signal } = {}) => request('GET',
  `/students/${encodeURIComponent(studentId)}/advising-draft-validation?${new URLSearchParams({ termId })}`, null, signal);

async function updateAdvisingWorkflow(path, body, signal) {
  const result = await request('PATCH', path, body, signal);
  notifyStudentWorkflowUpdated();
  return result;
}

export const markAdvisingDraftReady = (studentId, termId, { signal } = {}) => updateAdvisingWorkflow(
  `/students/${encodeURIComponent(studentId)}/advising-drafts/ready-for-review`, { termId }, signal);

export const processAdvisingSchedule = (studentId, termId, { signal } = {}) => updateAdvisingWorkflow(
  `/students/${encodeURIComponent(studentId)}/advising-schedules/process`, { termId }, signal);

export const reopenAdvisingSchedule = (studentId, termId, reason, { signal } = {}) => updateAdvisingWorkflow(
  `/students/${encodeURIComponent(studentId)}/advising-schedules/reopen`, { termId, reason }, signal);
