export const ROLE_DESTINATIONS = Object.freeze({
    ADVISOR: '/advisor/students',
    NORMAL_STUDENT: '/student/schedule',
    STUDENT: '/student/academic-records',
    ADVISING_STUDENT: '/student/academic-records',
    COORDINATOR: '/coordinator/advisors/assign',
    ADMINISTRATOR: '/admin/academic-terms',
});

export function validateLogin(email, password) {
    const fields = {};
    if (!email.trim()) fields.email = 'Enter your email address.';
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) fields.email = 'Enter a valid email address.';
    if (!password) fields.password = 'Enter your password.';
    return fields;
}

export function loginFeedback(error, phase) {
    const status = error?.response?.status;
    const { code, details } = error?.response?.data?.error ?? {};
    const result = (message, kind = 'service', fields = {}) => ({ message, kind, fields });
    if (phase === 'session') return result('Sign-in succeeded, but your session could not be verified. Please try again.', 'session');
    if (status === 429) return result('Too many sign-in attempts. Please wait and try again.', 'rate');
    if (error?.code === 'ECONNABORTED' || error?.code === 'ETIMEDOUT') return result('Sign-in timed out. Please try again.');
    if (!error?.response) return result('Unable to connect. Please try again.');
    if (status >= 500 || status === 404) return result('Sign-in is temporarily unavailable. Please try again.');
    if (code === 'CSRF_INVALID') return result('Your sign-in request expired. Refresh the page and try again.');
    // Do not reveal whether a particular email belongs to an inactive or restricted account.
    if (status === 401 || ['INVALID_CREDENTIALS', 'INVALID_DOMAIN', 'ACCOUNT_INACTIVE'].includes(code)) return result('Incorrect email or password.', 'credentials');
    if (status === 400 || status === 422) {
        const fields = {};
        if (Array.isArray(details)) for (const detail of details) {
            if (detail?.field === 'body.email') fields.email = 'Enter a valid email address.';
            if (detail?.field === 'body.password') fields.password = 'Enter your password.';
        }
        return result(Object.keys(fields).length ? '' : 'Check your email and password and try again.', 'validation', fields);
    }
    if (status === 403) return result('Sign-in was denied. If this continues, contact support.', 'access');
    return result('Sign-in failed. Please try again.');
}

export async function authenticate(api, email, password, onStage = () => {}) {
    let phase = 'login';
    try {
        const response = await api.post('/auth/login', { email: email.trim().toLowerCase(), password }, { timeout: 15000 });
        const role = response.data?.data?.role;
        if (typeof role !== 'string' || !role) return { feedback: { message: 'Sign-in returned an unexpected response. Please try again.', kind: 'service', fields: {} } };
        phase = 'session';
        onStage('Verifying your session…');
        const session = await api.get('/auth/me', { timeout: 15000 });
        const user = session.data?.data?.user;
        if (!user || typeof user.role !== 'string' || user.role !== role) throw new Error('Session mismatch');
        const destination = Object.hasOwn(ROLE_DESTINATIONS, user.role) ? ROLE_DESTINATIONS[user.role] : null;
        if (!destination) return { feedback: { message: 'Your account has no available home page. Contact support.', kind: 'access', fields: {} } };
        return { user, destination };
    } catch (error) {
        return { feedback: loginFeedback(error, phase) };
    }
}
