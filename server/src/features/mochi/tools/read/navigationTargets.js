// Only fixed, existing routes; no arbitrary URLs, record IDs or route parameters.
const students = ['normal_student', 'advising_student'];
export const NAVIGATION_TARGETS = Object.freeze({
    MY_TRANSCRIPT: { title: 'Your transcript', actors: ['advising_student'] },
    MY_ACADEMIC_RECORDS: { title: 'Your academic records', actors: ['advising_student'] },
    MY_WEEKLY_SCHEDULE: { title: 'Your weekly schedule', actors: students },
    MY_REGISTERED_COURSES: { title: 'Your registered courses', actors: students },
    MY_PREFERENCES: { title: 'Your scheduling preferences', actors: ['advising_student'] },
    MY_WALLET: { title: 'Your wallet', actors: ['advising_student'] },
    MY_GRADUATION_PLAN: { title: 'Your graduation plan', actors: ['advising_student'] },
    ADVISOR_ASSIGNED_STUDENTS: { title: 'Your assigned students', actors: ['advisor'] },
    COORDINATOR_STUDENT_DIRECTORY: { title: 'Student directory', actors: ['coordinator'] },
    COORDINATOR_SLOT_REQUESTS: { title: 'Slot-change requests', actors: ['coordinator'] },
    ADMIN_TERMS: { title: 'Academic terms', actors: ['administrator'] },
    ADMIN_OFFERINGS: { title: 'Course offerings', actors: ['administrator'] },
});
export const allowed = (actor, target) => Object.hasOwn(NAVIGATION_TARGETS, target) && NAVIGATION_TARGETS[target].actors.includes(actor);
export const resource = (actor, target) => `mochi-navigation:${actor}:${target}`;
export const isNavigationResource = value => typeof value === 'string' && value.startsWith('mochi-navigation:');
export function navigationReferenceAllows(reference, actor, target) {
    const [, storedActor, storedTarget] = String(reference?.resource).split(':');
    return reference?.resource === resource(storedActor, storedTarget) && storedTarget === target
        && reference.permission === 'role-navigation' && (!actor || actor === storedActor) && allowed(storedActor, target);
}
