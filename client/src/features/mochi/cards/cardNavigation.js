// Role/type eligibility for previews and the explicitly allowlisted live destinations.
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

export function productionNavigationPath(navigation, type, role) {
    const routes = { MY_SCHEDULE: '/student/schedule', MY_COURSES: '/student/registered-courses', MY_SLOT_CHANGE_REQUESTS: '/student/schedule' };
    if (!navigation || !Object.hasOwn(routes, navigation.target) || !Object.hasOwn(candidates, navigation.target)) return null;
    const candidate = candidates[navigation.target];
    if (candidate.type !== type || !candidate.roles.includes(role)) return null;
    const params = navigation.params;
    if (!params || typeof params !== 'object' || Array.isArray(params) || Object.keys(params).length !== 1 || typeof params.termId !== 'string' || !/^[a-f0-9]{24}$/i.test(params.termId)) return null;
    return `${routes[navigation.target]}?termId=${encodeURIComponent(params.termId)}`;
}
