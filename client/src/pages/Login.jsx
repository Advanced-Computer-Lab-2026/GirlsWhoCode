
import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import api from '../lib/api';
import { Button } from '@/components/ui/button';
import { useAuth } from '../context/AuthContext';

const Login = () => {
    const { initAuth } = useAuth();

    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [showPassword, setShowPassword] = useState(false);
    const [error, setError] = useState('');
    const [userRole, setUserRole] = useState(null);
    const [loading, setLoading] = useState(false);

    const navigate = useNavigate();

    const handleSubmit = async (e) => {
        e.preventDefault();
        setError('');
        setLoading(true);

        const cleanEmail = email.trim();

        try {
            const response = await api.post('/auth/login', {
                email: cleanEmail,
                password,
            });

            const role = response.data?.data?.role;
            setUserRole(role);

            // Synchronize the authenticated session with AuthContext.
            await initAuth();

            if (role === 'ADVISOR') {
                navigate('/advisor/students');
            } else if (role === 'NORMAL_STUDENT') {
                navigate('/student/schedule');
            } else if (role === 'STUDENT' || role === 'ADVISING_STUDENT') {
                navigate('/student/academic-records');
            } else if (role === 'COORDINATOR') {
                navigate('/coordinator/advisors/assign');
            } else if (role === 'ADMINISTRATOR') {
                navigate('/admin/academic-terms');
            }
        } catch (err) {
            const detailedMsg =
                err.response?.data?.error?.details?.[0]?.message;

            setError(
                detailedMsg ||
                    err.response?.data?.error?.message ||
                    'Invalid email or password.',
            );
        } finally {
            setLoading(false);
        }
    };

    const fillCredentials = (fillEmail) => {
        setEmail(fillEmail);
        setPassword('Password123!');
        setError('');
    };

    if (userRole) {
        return (
            <div className="flex min-h-screen items-center justify-center bg-muted/30 p-4">
                <div className="w-full max-w-md space-y-4 rounded-xl border border-border bg-card p-8 text-center shadow-xs">
                    <div className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                        German University in Cairo
                    </div>

                    <div className="inline-flex h-12 w-12 items-center justify-center rounded-full bg-emerald-500/10 text-2xl font-bold text-emerald-600">
                        ✓
                    </div>

                    <h1 className="text-2xl font-bold text-foreground">
                        Login Successful!
                    </h1>

                    <p className="text-sm text-muted-foreground">
                        Authenticated as{' '}
                        <span className="font-semibold text-foreground">
                            {userRole}
                        </span>.
                    </p>

                    <div className="space-y-2 pt-2">
                        {userRole === 'ADVISOR' && (
                            <Link
                                to="/advisor/students"
                                className="inline-flex w-full items-center justify-center rounded-lg bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground shadow-xs transition-all hover:bg-primary/90"
                            >
                                Open Advising Students Directory →
                            </Link>
                        )}

                        {(userRole === 'STUDENT' ||
                            userRole === 'ADVISING_STUDENT') && (
                            <>
                                <Link
                                    to="/student/academic-records"
                                    className="inline-flex w-full items-center justify-center rounded-lg bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground shadow-xs transition-all hover:bg-primary/90"
                                >
                                    Open Academic Records &amp; Transcript →
                                </Link>

                                <Link
                                    to="/student/my-assigned-advisor"
                                    className="inline-flex w-full items-center justify-center rounded-lg border border-border bg-background px-4 py-2.5 text-sm font-medium transition-all hover:bg-muted"
                                >
                                    View My Assigned Advisor
                                </Link>
                            </>
                        )}

                        {userRole === 'NORMAL_STUDENT' && (
                            <Link
                                to="/student/schedule"
                                className="inline-flex w-full items-center justify-center rounded-lg bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground shadow-xs transition-all hover:bg-primary/90"
                            >
                                Open My Schedule →
                            </Link>
                        )}

                        {userRole === 'COORDINATOR' && (
                            <Link
                                to="/coordinator/advisors/assign"
                                className="inline-flex w-full items-center justify-center rounded-lg bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground shadow-xs transition-all hover:bg-primary/90"
                            >
                                Open Coordinator Portal →
                            </Link>
                        )}

                        {userRole === 'ADMINISTRATOR' && (
                            <Link
                                to="/admin/academic-terms"
                                className="inline-flex w-full items-center justify-center rounded-lg bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground shadow-xs transition-all hover:bg-primary/90"
                            >
                                Open Academic Terms Portal →
                            </Link>
                        )}
                    </div>
                </div>
            </div>
        );
    }

    return (
        <div className="flex min-h-screen items-center justify-center bg-muted/20 p-4">
            <div className="w-full max-w-md space-y-6">
                <div className="space-y-2 text-center">
                    <div className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                        German University in Cairo
                    </div>

                    <h1 className="text-2xl font-bold tracking-tight text-foreground">
                        Academic Scheduling System
                    </h1>

                    <p className="text-xs text-muted-foreground">
                        Sign in with your university GUC credentials
                    </p>
                </div>

                <form
                    onSubmit={handleSubmit}
                    className="space-y-4 rounded-xl border border-border bg-card p-8 shadow-xs"
                >
                    {error && (
                        <div
                            role="alert"
                            className="rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-xs font-medium text-destructive"
                        >
                            {error}
                        </div>
                    )}

                    <div className="space-y-1.5">
                        <label className="block text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                            GUC Email Address
                        </label>

                        <input
                            type="email"
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                            className="w-full rounded-md border border-border bg-background px-3 py-2 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                            placeholder="name@guc.edu.eg or @student.guc.edu.eg"
                            required
                        />
                    </div>

                    <div className="space-y-1.5">
                        <div className="flex items-center justify-between">
                            <label className="block text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                                Password
                            </label>

                            <Link
                                to="/forgot-password"
                                className="text-xs text-primary hover:underline"
                            >
                                Forgot password?
                            </Link>
                        </div>

                        <div className="relative">
                            <input
                                type={showPassword ? 'text' : 'password'}
                                value={password}
                                onChange={(e) => setPassword(e.target.value)}
                                className="w-full rounded-md border border-border bg-background px-3 py-2 pr-16 font-mono text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                                placeholder="••••••••••••"
                                required
                            />

                            <button
                                type="button"
                                onClick={() => setShowPassword(!showPassword)}
                                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-xs font-medium text-muted-foreground hover:text-foreground"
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
                        {loading ? 'Authenticating…' : 'Sign In'}
                    </Button>

                    <div className="space-y-1.5 border-t border-border/60 pt-2">
                        <span className="block text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                            Quick fill credentials for testing:
                        </span>

                        <div className="flex flex-wrap gap-1.5">
                            <button
                                type="button"
                                onClick={() =>
                                    fillCredentials('advisor1@guc.edu.eg')
                                }
                                className="rounded-md border border-border bg-muted/60 px-2 py-1 text-xs text-foreground hover:bg-muted"
                            >
                                Advisor 1
                            </button>

                            <button
                                type="button"
                                onClick={() =>
                                    fillCredentials(
                                        'layla.nasser@student.guc.edu.eg',
                                    )
                                }
                                className="rounded-md border border-border bg-muted/60 px-2 py-1 text-xs text-foreground hover:bg-muted"
                            >
                                Student Layla
                            </button>

                            <button
                                type="button"
                                onClick={() =>
                                    fillCredentials('advisor5@guc.edu.eg')
                                }
                                className="rounded-md border border-border bg-muted/60 px-2 py-1 text-xs text-foreground hover:bg-muted"
                            >
                                Inactive Advisor 5
                            </button>
                        </div>
                    </div>
                </form>

                <div className="text-center text-xs text-muted-foreground">
                    Faculty of Media Engineering &amp; Technology · Spring 2026
                </div>
            </div>
        </div>
    );
};

export default Login;
