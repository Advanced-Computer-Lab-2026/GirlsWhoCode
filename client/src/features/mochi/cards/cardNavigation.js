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

const navigationPages = {
    MY_TRANSCRIPT: ['/student/academic-records?tab=transcript', ['ADVISING_STUDENT']],
    MY_ACADEMIC_RECORDS: ['/student/academic-records', ['ADVISING_STUDENT']],
    MY_WEEKLY_SCHEDULE: ['/student/schedule', ['NORMAL_STUDENT','ADVISING_STUDENT']],
    MY_REGISTERED_COURSES: ['/student/registered-courses', ['NORMAL_STUDENT','ADVISING_STUDENT']],
    MY_PREFERENCES: ['/student/scheduling-preferences', ['ADVISING_STUDENT']],
    MY_WALLET: ['/student/wallet', ['ADVISING_STUDENT']],
    MY_GRADUATION_PLAN: ['/student/graduation-plan', ['ADVISING_STUDENT']],
    ADVISOR_ASSIGNED_STUDENTS: ['/advisor/students', ['ADVISOR']],
    COORDINATOR_STUDENT_DIRECTORY: ['/coordinator/students', ['COORDINATOR']],
    COORDINATOR_SLOT_REQUESTS: ['/coordinator/slot-change-requests', ['COORDINATOR']],
    ADMIN_TERMS: ['/admin/academic-terms', ['ADMINISTRATOR']],
    ADMIN_OFFERINGS: ['/admin/course-offerings/view', ['ADMINISTRATOR']],
};
export function productionNavigationPath(navigation, type, role) {
    if (type === 'navigation') {
        if (!navigation || !Object.hasOwn(navigationPages, navigation.target) || !navigation.params
            || typeof navigation.params !== 'object' || Array.isArray(navigation.params) || Object.keys(navigation.params).length) return null;
        const [path, roles] = navigationPages[navigation.target];
        return roles.includes(role) ? path : null;
    }
    if (type === 'statistics' && navigation) {
        const { target, params } = navigation;
        if (!params || typeof params !== 'object' || Array.isArray(params)) return null;
        const keys = Object.keys(params);
        if (target === 'STUDENT_ACADEMIC_RECORDS' && ['ADVISOR','COORDINATOR'].includes(role)
            && keys.length === 1 && typeof params.studentId === 'string' && /^[a-f0-9]{24}$/i.test(params.studentId))
            return `/${role.toLowerCase()}/students/${params.studentId}/academic-records`;
        if (target === 'COORDINATOR_SLOT_CHANGE_REQUESTS' && role === 'COORDINATOR' && !keys.length) return '/coordinator/slot-change-requests';
        // Historical generic pending-work cards remain visible without the obsolete link.
        if (target === 'COORDINATOR_PENDING_WORK') return null;
        if (target === 'ADMIN_ACADEMIC_TERMS' && role === 'ADMINISTRATOR' && !keys.length) return '/admin/academic-terms';
        if (target === 'ADMIN_COURSE_OFFERINGS' && role === 'ADMINISTRATOR' && keys.length === 1
            && typeof params.termId === 'string' && /^[a-f0-9]{24}$/i.test(params.termId))
            return `/admin/course-offerings/view?termId=${encodeURIComponent(params.termId)}`;
        return null;
    }
    const routes = { MY_SCHEDULE: '/student/schedule', MY_COURSES: '/student/registered-courses', MY_SLOT_CHANGE_REQUESTS: '/student/schedule' };
    if (!navigation || !Object.hasOwn(routes, navigation.target) || !Object.hasOwn(candidates, navigation.target)) return null;
    const candidate = candidates[navigation.target];
    if (candidate.type !== type || !candidate.roles.includes(role)) return null;
    const params = navigation.params;
    if (!params || typeof params !== 'object' || Array.isArray(params) || Object.keys(params).length !== 1 || typeof params.termId !== 'string' || !/^[a-f0-9]{24}$/i.test(params.termId)) return null;
    return `${routes[navigation.target]}?termId=${encodeURIComponent(params.termId)}`;
}
