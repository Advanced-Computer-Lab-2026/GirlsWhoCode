// Preview-only eligibility rules for proposed, parameterless destinations.
// No production destinations have been approved, so this module returns no URLs.
const candidates = {
    MY_SCHEDULE: { type: 'schedule', roles: ['NORMAL_STUDENT', 'ADVISING_STUDENT'] },
    MY_COURSES: { type: 'course', roles: ['NORMAL_STUDENT', 'ADVISING_STUDENT'] },
    MY_SLOT_CHANGE_REQUESTS: { type: 'request', roles: ['ADVISING_STUDENT'] },
    COORDINATOR_PENDING_WORK: { type: 'request', roles: ['COORDINATOR'] },
    ADMIN_COURSE_OFFERINGS: { type: 'course', roles: ['ADMINISTRATOR'] },
};

export function previewNavigationState(navigation, type, role) {
    if (navigation === undefined) return 'none';
    if (!navigation || typeof navigation.target !== 'string'
        || !Object.hasOwn(candidates, navigation.target)
        || (navigation.params !== undefined && (!navigation.params || typeof navigation.params !== 'object'
            || Array.isArray(navigation.params) || Object.keys(navigation.params).length))) return 'rejected';

    const candidate = candidates[navigation.target];
    return candidate.type === type && candidate.roles.includes(role) ? 'inactive' : 'rejected';
}
