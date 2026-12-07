import { studentScheduleTools, revalidateStudentSchedulePermission } from './studentScheduleTools.js';

export const readTools = Object.freeze([...studentScheduleTools]);

// Integration hook for the owner-scoped history service. Unknown references fail closed.
export const revalidateReadPermission = revalidateStudentSchedulePermission;
