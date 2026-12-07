import { studentScheduleTools, revalidateStudentSchedulePermission } from './studentScheduleTools.js';

import { advisingStudentTools, revalidateAdvisingStudentPermission, isAdvisingResource } from './advisingStudentTools.js';
export const readTools = Object.freeze([...studentScheduleTools, ...advisingStudentTools]);

// Integration hook for the owner-scoped history service. Unknown references fail closed.
export async function revalidateReadPermission(input) {
    if (isAdvisingResource(input?.reference?.resource)) return revalidateAdvisingStudentPermission(input);
    return revalidateStudentSchedulePermission(input);
}
