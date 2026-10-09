
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import api from '../lib/api';
import { Button } from '@/components/ui/button';
import { useAuth } from '../context/AuthContext';

const ROLE_DESTINATIONS = {
    ADVISOR: '/advisor/students',
    NORMAL_STUDENT: '/student/schedule',
    STUDENT: '/student/academic-records',
    ADVISING_STUDENT: '/student/academic-records',
    COORDINATOR: '/coordinator/advisors/assign',
    ADMINISTRATOR: '/admin/academic-terms',
};

const TEST_ACCOUNTS = [
    { label: 'Advisor 1', email: 'advisor1@guc.edu.eg' },
    {
        label: 'Student Layla',
        email: 'layla.nasser@student.guc.edu.eg',
    },
    { label: 'Inactive Advisor 5', email: 'advisor5@guc.edu.eg' },
];

function interpretError(error, phase = 'login') {
    const status = error.response?.status ?? null;
    const serverError = error.response?.data?.error;
    const code = serverError?.code || null;

    const details = serverError?.details;
    const validationMessage = Array.isArray(details)
        ? details.find((detail) => typeof detail?.message === 'string')
              ?.message
        : null;

    const backendMessage =
        typeof serverError?.message === 'string'
            ? serverError.message
            : null;

    let title = 'Login failed';
    let message ;
    let suggestion = 'Please try again.';

    if (phase === 'session') {
        title = 'Session verification failed';
        message =
            'The login request succeeded, but your session could not be verified.';
        suggestion =
            'Your credentials were accepted. Check your server connection and session configuration.';

        if (status === 401 || status === 403) {
            message =
                'Your credentials were accepted, but the server did not recognize your session.';
            suggestion =
                'The session cookie may not be saved or returned correctly.';
        } else if (!error.response) {
            suggestion =
                'The server could not be reached during session verification.';
        }
    } else if (code === 'INVALID_CREDENTIALS') {
        title = 'Invalid credentials';
        message = 'The email or password was not accepted.';
        suggestion =
            'Check the credentials and confirm that this account exists in the connected database.';
    } else if (code === 'INVALID_DOMAIN') {
        title = 'Invalid email domain';
        message = backendMessage || 'This email domain is not permitted.';
        suggestion = 'Check that you are using the correct university email.';
    } else if (code === 'ACCOUNT_INACTIVE') {
        title = 'Account inactive';
        message =
            backendMessage ||
            'This account is currently inactive.';
        suggestion = 'Contact the system administrator.';
    } else if (status === 400 || status === 422) {
        title = 'Invalid login request';
        message =
            validationMessage ||
            backendMessage ||
            'The server rejected the submitted data.';
        suggestion = 'Check your email format and required fields.';
    } else if (status === 401) {
        title = 'Authentication rejected';
        message = backendMessage || 'The server rejected authentication.';
        suggestion = 'Check your credentials and try again.';
    } else if (status === 403) {
        title = 'Access denied';
        message =
            backendMessage || 'The server refused this login request.';
        suggestion = 'Check your account status or permissions.';
    } else if (status === 404) {
        title = 'Login endpoint not found';
        message = 'The server returned HTTP 404.';
        suggestion =
            'Check the API base URL and backend authentication routes.';
    } else if (status === 429) {
        title = 'Too many requests';
        message = 'The server temporarily limited login attempts.';
        suggestion = 'Please try again later.';
    } else if (status >= 500) {
        title = 'Server error';
        message = `The server returned HTTP ${status}.`;
        suggestion =
            'The backend encountered a problem. Check its terminal logs.';
    } else if (!error.response) {
        if (error.code === 'ECONNABORTED') {
            title = 'Request timed out';
            message = 'The backend took too long to respond.';
            suggestion =
                'Check whether the server and database are responding.';
        } else {
            title = 'Connection problem';
            message =
                'The browser could not obtain a response from the API.';
            suggestion =
                'Check that the backend is running and that the API URL and CORS settings are correct.';
        }
    } else {
        message =
            backendMessage || 'The server could not complete your login.';
    }

    return {
        title,
        message,
        suggestion,
        status,
        code,
        phase,
    };
}

export default function Login() {
    const navigate = useNavigate();
    const { login: updateAuth } = useAuth();

    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [showPassword, setShowPassword] = useState(false);
    const [loading, setLoading] = useState(false);
    const [stage, setStage] = useState('');
    const [error, setError] = useState(null);

    const handleSubmit = async (event) => {
        event.preventDefault();

        if (loading) return;

        setError(null);
        setLoading(true);
        setStage('Checking credentials');

        const cleanEmail = email.trim().toLowerCase();

        try {
            const loginResponse = await api.post('/auth/login', {
                email: cleanEmail,
                password,
            });

            const returnedRole = loginResponse.data?.data?.role;

            if (!returnedRole) {
                setError({
                    title: 'Unexpected API response',
                    message:
                        'The login endpoint returned success without a user role.',
                    suggestion:
                        'Check the response contract for POST /api/auth/login.',
                    status: loginResponse.status,
                    code: 'MISSING_ROLE',
                    phase: 'login',
                });
                return;
            }

            setStage('Verifying session');

            let sessionResponse;

            try {
                sessionResponse = await api.get('/auth/me');
            } catch (sessionError) {
                setError(interpretError(sessionError, 'session'));
                return;
            }

            const user = sessionResponse.data?.data?.user;

            if (!user || !user.role) {
                setError({
                    title: 'Invalid session response',
                    message:
                        'The session endpoint did not return the expected user information.',
                    suggestion:
                        'Check the response contract for GET /api/auth/me.',
                    status: sessionResponse.status,
                    code: 'INVALID_SESSION_RESPONSE',
                    phase: 'session',
                });
                return;
            }

            if (user.role !== returnedRole) {
                setError({
                    title: 'Inconsistent authentication response',
                    message:
                        'The login and session endpoints returned different user roles.',
                    suggestion:
                        'Check role resolution and session handling on the backend.',
                    status: sessionResponse.status,
                    code: 'ROLE_MISMATCH',
                    phase: 'session',
                });
                return;
            }

            const destination = ROLE_DESTINATIONS[user.role];

            if (!destination) {
                setError({
                    title: 'Unsupported user role',
                    message:
                        'Authentication succeeded, but no page is configured for this role.',
                    suggestion:
                        'Check the frontend role-to-route configuration.',
                    status: sessionResponse.status,
                    code: 'UNKNOWN_ROLE',
                    phase: 'navigation',
                });
                return;
            }

            updateAuth(user);
            navigate(destination, { replace: true });
        } catch (requestError) {
            setError(interpretError(requestError));
        } finally {
            setLoading(false);
            setStage('');
        }
    };

    const fillCredentials = (accountEmail) => {
        setEmail(accountEmail);
        setPassword('Password123!');
        setError(null);
    };

    return (
        <div className="flex min-h-screen items-center justify-center bg-muted/20 p-4">
            <div className="w-full max-w-md space-y-6">
                <div className="space-y-2 text-center">
                    <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                        German University in Cairo
                    </p>

                    <h1 className="text-2xl font-bold tracking-tight text-foreground">
                        Academic Scheduling System
                    </h1>

                    <p className="text-sm text-muted-foreground">
                        Sign in with your university credentials
                    </p>
                </div>

                <form
                    onSubmit={handleSubmit}
                    className="space-y-5 rounded-xl border border-border bg-card p-6 shadow-sm sm:p-8"
                >
                    {error && (
                        <div
                            role="alert"
                            aria-live="polite"
                            className="space-y-3 rounded-lg border border-red-300 bg-red-50 p-4 text-sm text-red-900"
                        >
                            <div className="flex items-start gap-2">
                                <span aria-hidden="true">⚠</span>
                                <div className="space-y-1">
                                    <p className="font-bold">
                                        {error.title}
                                    </p>
                                    <p>{error.message}</p>
                                </div>
                            </div>

                            <p className="text-xs">
                                <span className="font-semibold">
                                    What to check:
                                </span>{' '}
                                {error.suggestion}
                            </p>

                            <div className="flex flex-wrap gap-2 border-t border-red-200 pt-3 text-xs">
                                {error.status !== null && (
                                    <span className="rounded border border-red-200 bg-white px-2 py-1 font-mono">
                                        HTTP {error.status}
                                    </span>
                                )}

                                {error.code && (
                                    <span className="rounded border border-red-200 bg-white px-2 py-1 font-mono">
                                        {error.code}
                                    </span>
                                )}

                                <span className="rounded border border-red-200 bg-white px-2 py-1">
                                    {error.phase === 'session'
                                        ? 'Session verification'
                                        : error.phase === 'navigation'
                                          ? 'Navigation'
                                          : 'Login request'}
                                </span>
                            </div>
                        </div>
                    )}

                    <div className="space-y-2">
                        <label
                            htmlFor="login-email"
                            className="block text-xs font-semibold uppercase tracking-wider text-muted-foreground"
                        >
                            GUC Email Address
                        </label>

                        <input
                            id="login-email"
                            type="email"
                            autoComplete="username"
                            value={email}
                            onChange={(event) => {
                                setEmail(event.target.value);
                                if (error) setError(null);
                            }}
                            placeholder="name@guc.edu.eg"
                            required
                            disabled={loading}
                            className="w-full rounded-md border border-border bg-background px-3 py-2.5 text-sm text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60"
                        />
                    </div>

                    <div className="space-y-2">
                        <div className="flex items-center justify-between">
                            <label
                                htmlFor="login-password"
                                className="block text-xs font-semibold uppercase tracking-wider text-muted-foreground"
                            >
                                Password
                            </label>

                            <Link
                                to="/forgot-password"
                                className="text-xs font-medium text-primary hover:underline"
                            >
                                Forgot password?
                            </Link>
                        </div>

                        <div className="relative">
                            <input
                                id="login-password"
                                type={showPassword ? 'text' : 'password'}
                                autoComplete="current-password"
                                value={password}
                                onChange={(event) => {
                                    setPassword(event.target.value);
                                    if (error) setError(null);
                                }}
                                placeholder="Enter your password"
                                required
                                disabled={loading}
                                className="w-full rounded-md border border-border bg-background px-3 py-2.5 pr-16 text-sm text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60"
                            />

                            <button
                                type="button"
                                aria-label={
                                    showPassword
                                        ? 'Hide password'
                                        : 'Show password'
                                }
                                onClick={() =>
                                    setShowPassword((previous) => !previous)
                                }
                                className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-medium text-muted-foreground hover:text-foreground"
                            >
                                {showPassword ? 'Hide' : 'Show'}
                            </button>
                        </div>
                    </div>

                    <Button
                        type="submit"
                        className="w-full"
                        disabled={loading}
                    >
                        {loading ? stage : 'Sign In'}
                    </Button>

                    <div className="space-y-2 border-t border-border/60 pt-4">
                        <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                            Development Test Accounts
                        </p>

                        <p className="text-xs text-muted-foreground">
                            Quick-fill uses the configured test password.
                            These accounts must exist in your current database.
                        </p>

                        <div className="flex flex-wrap gap-2">
                            {TEST_ACCOUNTS.map((account) => (
                                <button
                                    key={account.email}
                                    type="button"
                                    disabled={loading}
                                    onClick={() =>
                                        fillCredentials(account.email)
                                    }
                                    className="rounded-md border border-border bg-muted/60 px-2.5 py-1.5 text-xs text-foreground transition-colors hover:bg-muted disabled:opacity-50"
                                >
                                    {account.label}
                                </button>
                            ))}
                        </div>
                    </div>
                </form>

                <p className="text-center text-xs text-muted-foreground">
                    Faculty of Media Engineering &amp; Technology
                </p>
            </div>
        </div>
    );
}
