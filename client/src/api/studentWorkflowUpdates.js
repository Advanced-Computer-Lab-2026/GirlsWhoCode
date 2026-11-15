export const studentWorkflowUpdatedEvent = 'acl:student-workflow-updated';

export function notifyStudentWorkflowUpdated() {
    window.dispatchEvent(new Event(studentWorkflowUpdatedEvent));
}
