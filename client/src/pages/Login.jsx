import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../lib/api';
import { Button } from '@/components/ui/button';

// Role-to-path mapping. Extend when other role dashboards are implemented.
function roleHomePath(role) {
    switch (role) {
        case 'ADVISOR': return '/advisor/students';
        case 'COORDINATOR': return '/coordinator/advisors/add';
        case 'ADMINISTRATOR': return '/admin/academic-terms';
        case 'NORMAL_STUDENT': return '/';
        case 'ADVISING_STUDENT': return '/';
        default: return '/';
    }
}

const Login = () => {
    const navigate = useNavigate();
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [error, setError] = useState('');
    const [loading, setLoading] = useState(false);

    const handleSubmit = async (e) => {
        e.preventDefault();
        setError('');
        setLoading(true);
        try {
            const response = await api.post('/auth/login', { email, password });
            const role = response.data?.data?.role;
            navigate(roleHomePath(role), { replace: true });
        } catch (err) {
            setError(err.response?.data?.error?.message || 'An unexpected error occurred.');
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="flex items-center justify-center min-h-screen bg-background">
            <form onSubmit={handleSubmit} className="p-8 bg-card rounded-lg border border-border shadow-sm w-full max-w-md">
                <h1 className="text-2xl font-semibold mb-6 text-center text-foreground">GUC ACL Sign In</h1>
                {error && <p role="alert" className="text-destructive mb-4 text-sm">{error}</p>}
                <div className="space-y-4">
                    <div className="space-y-1">
                        <label htmlFor="email" className="block text-sm font-medium text-foreground">GUC Email</label>
                        <input
                            id="email"
                            type="email"
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                            className="w-full rounded-md border border-border bg-background px-3 py-2 text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
                            placeholder="you@guc.edu.eg"
                            required
                            autoComplete="email"
                        />
                    </div>
                    <div className="space-y-1">
                        <label htmlFor="password" className="block text-sm font-medium text-foreground">Password</label>
                        <input
                            id="password"
                            type="password"
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            className="w-full rounded-md border border-border bg-background px-3 py-2 text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
                            required
                            autoComplete="current-password"
                        />
                    </div>
                    <Button type="submit" className="w-full" disabled={loading}>
                        {loading ? 'Signing in…' : 'Sign in'}
                    </Button>
                </div>
            </form>
        </div>
    );
};

export default Login;
