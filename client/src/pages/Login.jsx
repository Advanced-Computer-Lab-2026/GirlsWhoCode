import React, { useState } from 'react';
import api from '../lib/api';
import { Button } from '@/components/ui/button';

const Login = () => {
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [error, setError] = useState('');
    const [success, setSuccess] = useState(false);
    const [loading, setLoading] = useState(false);

    const handleSubmit = async (e) => {
        e.preventDefault();
        setError('');
        setSuccess(false);
        setLoading(true);

        try {
            const response = await api.post('/auth/login', { email, password });
            setSuccess(true);
        } catch (err) {
            setError(err.response?.data?.error?.message || 'An unexpected error occurred.');
        } finally {
            setLoading(false);
        }
    };

    if (success) {
        return (
            <div className="flex flex-col items-center justify-center min-h-screen">
                <h1 className="text-2xl font-bold text-green-600">Login Successful!</h1>
                <p className="text-gray-600">Welcome back to GUC ACL.</p>
            </div>
        );
    }

    return (
        <div className="flex items-center justify-center min-h-screen bg-gray-50">
            <form onSubmit={handleSubmit} className="p-8 bg-white rounded-lg shadow-md w-full max-w-md">
                <h2 className="text-2xl font-bold mb-6 text-center">GUC ACL Login</h2>
                {error && <p className="text-red-500 mb-4 text-sm">{error}</p>}
                <div className="space-y-4">
                    <div>
                        <label className="block text-sm font-medium mb-1">GUC Email</label>
                        <input
                            type="email"
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                            className="w-full p-2 border rounded focus:ring-2 focus:ring-blue-500 outline-none"
                            placeholder="email@guc.edu.eg"
                            required
                        />
                    </div>
                    <div className="flex justify-end">
                        <a href="/forgot-password" className="text-sm text-blue-600 hover:underline">
                            Forgot Password?
                        </a>
                    </div>
                    <div>
                        <label className="block text-sm font-medium mb-1">Password</label>
                        <input
                            type="password"
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            className="w-full p-2 border rounded focus:ring-2 focus:ring-blue-500 outline-none"
                            required
                        />
                    </div>
                    <Button type="submit" className="w-full" disabled={loading}>
                        {loading ? 'Logging in...' : 'Login'}
                    </Button>
                </div>
            </form>
        </div>
    );
};

export default Login;
