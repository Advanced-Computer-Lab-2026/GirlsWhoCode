import React, { useState } from 'react';
import api from '../lib/api';
import { Button } from '@/components/ui/button';
import { useNavigate } from 'react-router-dom';

const ForgotPassword = () => {
    const [email, setEmail] = useState('');
    const [message, setMessage] = useState('');
    const [error, setError] = useState('');
    const [loading, setLoading] = useState(false);
    const navigate = useNavigate();

    const handleSubmit = async (e) => {
        e.preventDefault();
        setMessage('');
        setError('');
        setLoading(true);

        try {
            await api.post('/auth/forgot-password', { email });
            setMessage('If an account exists with this email, a reset code has been sent.');
        } catch (err) {
            setError(err.response?.data?.error?.message || 'An unexpected error occurred.');
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="flex items-center justify-center min-h-screen bg-gray-50">
            <form onSubmit={handleSubmit} className="p-8 bg-white rounded-lg shadow-md w-full max-w-md">
                <h2 className="text-2xl font-bold mb-6 text-center">Reset Password</h2>
                <p className="text-gray-600 mb-6 text-center">
                    Enter your GUC email to receive a one-time password.
                </p>
                {error && <p className="text-red-500 mb-4 text-sm">{error}</p>}
                {message && <p className="text-green-600 mb-4 text-sm text-center">{message}</p>}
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
                    <Button type="submit" className="w-full" disabled={loading}>
                        {loading ? 'Sending...' : 'Send Reset Code'}
                    </Button>
                    <div className="text-center mt-4">
                        <a href="/login" className="text-sm text-blue-600 hover:underline">
                            Back to Login
                        </a>
                    </div>
                    {message && (
                        <Button
                            type="button"
                            variant="outline"
                            className="w-full mt-2"
                            onClick={() => navigate(`/reset-password?email=${encodeURIComponent(email)}`)}
                        >
                            Enter OTP
                        </Button>
                    )}
                </div>
            </form>
        </div>
    );
};

export default ForgotPassword;
