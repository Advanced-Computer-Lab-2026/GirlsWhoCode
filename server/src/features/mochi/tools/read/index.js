import { studentScheduleTools, revalidateStudentSchedulePermission } from './studentScheduleTools.js';

import { advisingStudentTools, revalidateAdvisingStudentPermission, isAdvisingResource } from './advisingStudentTools.js';
import { staffStudentTools, revalidateStaffStudentPermission, isStaffStudentResource } from './staffStudentTools.js';
import { operationsTools, revalidateOperationsPermission, isOperationsResource } from './operationsTools.js';
import { slotAlternativesTools, revalidateSlotAlternativesPermission, isSlotAlternativesResource } from './slotAlternativesTool.js';
export const readTools = Object.freeze([...studentScheduleTools, ...advisingStudentTools, ...staffStudentTools, ...operationsTools, ...slotAlternativesTools]);

// Integration hook for the owner-scoped history service. Unknown references fail closed.
export async function revalidateReadPermission(input) {
    if (isSlotAlternativesResource(input?.reference?.resource)) return revalidateSlotAlternativesPermission(input);
    if (isOperationsResource(input?.reference?.resource)) return revalidateOperationsPermission(input);
    if (isStaffStudentResource(input?.reference?.resource)) return revalidateStaffStudentPermission(input);
    if (isAdvisingResource(input?.reference?.resource)) return revalidateAdvisingStudentPermission(input);
    return revalidateStudentSchedulePermission(input);
}
