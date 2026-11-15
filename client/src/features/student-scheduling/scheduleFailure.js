import { describeStudentError } from './studentScheduleErrors.js';

// Classify only documented API codes; a permission error must never look like missing data.
export function describeScheduleFailure(error) {
    const status = error.response?.status;
    const code = error.response?.data?.error?.code;
    if (status === 404 && code === 'SCHEDULE_NOT_FOUND') {
        return { kind: 'missing', message: 'No schedule is available for the selected academic term. You can select another term or try again later.' };
    }
    if (status === 403 && code === 'SCHEDULE_NOT_VISIBLE') {
        return { kind: 'unavailable', message: 'Your schedule is not available for viewing yet. It will appear when it is ready for student review or processed.' };
    }
    return { kind: 'error', message: status === 403
        ? error.response?.data?.error?.message || 'Access denied.'
        : describeStudentError(error, 'schedule lookup') };
}
