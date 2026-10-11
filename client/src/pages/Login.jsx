import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import api from '../lib/api';
import { Button } from '@/components/ui/button';
import { useAuth } from '../context/useAuth';

const ROLE_DESTINATIONS = {
    ADVISOR: '/advisor/students',
    NORMAL_STUDENT: '/student/schedule',
    STUDENT: '/student/academic-records',
    ADVISING_STUDENT: '/student/academic-records',
    COORDINATOR: '/coordinator/advisors/assign',
    ADMINISTRATOR: '/admin/academic-terms',
};

function interpretError(error, phase) {
    const status = error.response?.status;
    const code = error.response?.data?.error?.code;

    if (status === 429) {
        return 'Too many attempts. Please wait a little before trying again.';
    }

    if (!error.response || status >= 500 || status === 404) {
        return 'We couldn’t connect to the sign-in service. Please try again shortly.';
    }

    if (phase === 'session') {
        return 'We couldn’t finish signing you in. Please refresh the page and try again.';
    }

    if (code === 'ACCOUNT_INACTIVE') {
        return 'Your account is inactive. Please contact the administrator.';
    }

    if (code === 'INVALID_DOMAIN') {
        return 'Please use your GUC staff or student email address.';
    }

    if (status === 401 || code === 'INVALID_CREDENTIALS') {
        return 'The email or password is incorrect. Please check and try again.';
    }

    if (status === 403) {
        return 'Sign-in is unavailable for this account. Please contact the administrator if this continues.';
    }

    if (status === 400 || status === 422) {
        return 'Please check your email address and password and try again.';
    }

    return 'We couldn’t sign you in. Please try again.';
}

export default function Login() {
    const navigate = useNavigate();
    const { login: updateAuth } = useAuth();

    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [showPassword, setShowPassword] = useState(false);
    const [loading, setLoading] = useState(false);
    const [stage, setStage] = useState('');
    const [error, setError] = useState('');

    async function handleSubmit(event) {
        event.preventDefault();

        if (loading) return;

        setError('');
        setLoading(true);
        setStage('Signing in…');

        let phase = 'login';

        try {
            const loginResponse = await api.post('/auth/login', {
                email: email.trim().toLowerCase(),
                password,
            });

            const returnedRole = loginResponse.data?.data?.role;

            if (!returnedRole) {
                setError(
                    'We couldn’t finish signing you in. Please try again.',
                );
                return;
            }

            phase = 'session';
            setStage('Verifying your session…');

            const sessionResponse = await api.get('/auth/me');
            const user = sessionResponse.data?.data?.user;

            if (!user?.role || user.role !== returnedRole) {
                setError(
                    'We couldn’t verify your session. Please refresh the page and try again.',
                );
                return;
            }

            const destination = ROLE_DESTINATIONS[user.role];

            if (!destination) {
                setError(
                    'Your account does not have a configured home page. Please contact the administrator.',
                );
                return;
            }

            updateAuth(user);
            navigate(destination, { replace: true });
        } catch (requestError) {
            setError(interpretError(requestError, phase));
        } finally {
            setLoading(false);
            setStage('');
        }
    }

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
                    aria-busy={loading}
                    className="space-y-5 rounded-xl border border-border bg-card p-6 shadow-sm sm:p-8"
                >
                    {error && (
                        <div
                            role="alert"
                            className="rounded-lg border border-red-300 bg-red-50 p-4 text-sm text-red-900"
                        >
                            {error}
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
                            name="email"
                            type="email"
                            autoComplete="username"
                            autoCapitalize="none"
                            spellCheck={false}
                            value={email}
                            onChange={(event) => {
                                setEmail(event.target.value);
                                setError('');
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
                                name="password"
                                type={showPassword ? 'text' : 'password'}
                                autoComplete="current-password"
                                value={password}
                                onChange={(event) => {
                                    setPassword(event.target.value);
                                    setError('');
                                }}
                                placeholder="Enter your password"
                                required
                                disabled={loading}
                                className="w-full rounded-md border border-border bg-background px-3 py-2.5 pr-16 text-sm text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60"
                            />

                            <button
                                type="button"
                                disabled={loading}
                                aria-label={
                                    showPassword
                                        ? 'Hide password'
                                        : 'Show password'
                                }
                                onClick={() =>
                                    setShowPassword((previous) => !previous)
                                }
                                className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-medium text-muted-foreground hover:text-foreground disabled:opacity-60"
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

                    <p role="status" className="sr-only">
                        {loading ? stage : ''}
                    </p>
                </form>

                <p className="text-center text-xs text-muted-foreground">
                    Faculty of Media Engineering &amp; Technology
                </p>
            </div>
        </div>
    );
}