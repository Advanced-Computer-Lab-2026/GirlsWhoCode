import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import api from '../lib/api';
import { Button } from '@/components/ui/button';

const Login = () => {
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [error, setError] = useState('');
    const [userRole, setUserRole] = useState(null);
    const [loading, setLoading] = useState(false);
    const navigate = useNavigate();

    const handleSubmit = async (e) => {
        e.preventDefault();
        setError('');
        setLoading(true);

        try {
            const response = await api.post('/auth/login', { email, password });
            const role = response.data?.data?.role;
            setUserRole(role);
            // Quick role redirect
            if (role === 'ADVISOR') {
                navigate('/advisor/students');
            } else if (role === 'STUDENT' || role === 'ADVISING_STUDENT') {
                navigate('/student/academic-records');
            } else if (role === 'COORDINATOR') {
                navigate('/coordinator/advisors/assign');
            } else if (role === 'ADMINISTRATOR') {
                navigate('/admin/academic-terms');
            }
        } catch (err) {
            setError(err.response?.data?.error?.message || 'Invalid email or password.');
        } finally {
            setLoading(false);
        }
    };

    if (userRole) {
        return (
            <div className="flex min-h-screen items-center justify-center p-4 bg-muted/30">
                <div className="w-full max-w-md rounded-xl border border-border bg-card p-8 shadow-xs text-center space-y-4">
                    <div className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                        German University in Cairo
                    </div>
                    <div className="inline-flex h-12 w-12 items-center justify-center rounded-full bg-emerald-500/10 text-emerald-600 text-2xl font-bold">
                        ✓
                    </div>
                    <h1 className="text-2xl font-bold text-foreground">Login Successful!</h1>
                    <p className="text-sm text-muted-foreground">
                        Authenticated as <span className="font-semibold text-foreground">{userRole}</span>.
                    </p>

                    <div className="pt-2 space-y-2">
                        {userRole === 'ADVISOR' && (
                            <Link
                                to="/advisor/students"
                                className="inline-flex w-full items-center justify-center rounded-lg bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground shadow-xs hover:bg-primary/90 transition-all"
                            >
                                Open Advising Students Directory →
                            </Link>
                        )}
                        {(userRole === 'STUDENT' || userRole === 'ADVISING_STUDENT') && (
                            <>
                                <Link
                                    to="/student/academic-records"
                                    className="inline-flex w-full items-center justify-center rounded-lg bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground shadow-xs hover:bg-primary/90 transition-all"
                                >
                                    Open Academic Records & Transcript →
                                </Link>
                                <Link
                                    to="/student/my-assigned-advisor"
                                    className="inline-flex w-full items-center justify-center rounded-lg border border-border bg-background px-4 py-2.5 text-sm font-medium hover:bg-muted transition-all"
                                >
                                    View My Assigned Advisor
                                </Link>
                            </>
                        )}
                        {userRole === 'COORDINATOR' && (
                            <Link
                                to="/coordinator/advisors/assign"
                                className="inline-flex w-full items-center justify-center rounded-lg bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground shadow-xs hover:bg-primary/90 transition-all"
                            >
                                Open Coordinator Portal →
                            </Link>
                        )}
                        {userRole === 'ADMINISTRATOR' && (
                            <Link
                                to="/admin/academic-terms"
                                className="inline-flex w-full items-center justify-center rounded-lg bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground shadow-xs hover:bg-primary/90 transition-all"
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
        <div className="flex min-h-screen items-center justify-center p-4 bg-muted/20">
            <div className="w-full max-w-md space-y-6">
                <div className="text-center space-y-2">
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

                <form onSubmit={handleSubmit} className="rounded-xl border border-border bg-card p-8 shadow-xs space-y-4">
                    {error && (
                        <div role="alert" className="rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-xs font-medium text-destructive">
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
                            <Link to="/forgot-password" className="text-xs text-primary hover:underline">
                                Forgot password?
                            </Link>
                        </div>
                        <input
                            type="password"
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            className="w-full rounded-md border border-border bg-background px-3 py-2 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                            placeholder="••••••••••••"
                            required
                        />
                    </div>

                    <Button type="submit" className="w-full" disabled={loading}>
                        {loading ? 'Authenticating…' : 'Sign In'}
                    </Button>
                </form>

                <div className="text-center text-xs text-muted-foreground">
                    Faculty of Media Engineering & Technology · Spring 2026
                </div>
            </div>
        </div>
    );
};

export default Login;
