import { useState } from 'react';
import { ArrowLeft, ArrowRight, KeyRound, CheckCircle2 } from 'lucide-react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import api from '../lib/api';
import WinterLoginScene from '../components/winter/WinterLoginScene';

export default function ResetPassword() {
    const [searchParams] = useSearchParams();
    const navigate = useNavigate();
    const [email, setEmail] = useState(searchParams.get('email') || '');
    const [otp, setOtp] = useState('');
    const [password, setPassword] = useState('');
    const [showPassword, setShowPassword] = useState(false);
    const [error, setError] = useState('');
    const [success, setSuccess] = useState(false);
    const [loading, setLoading] = useState(false);

    async function handleSubmit(event) {
        event.preventDefault();
        if (loading) return;
        setError('');
        setLoading(true);
        try {
            await api.post('/auth/reset-password', { email: email.trim(), otp: otp.trim(), password });
            setSuccess(true);
            setPassword('');
        } catch {
            // Avoid leaking raw backend messages, codes, paths, or stack traces.
            setError('Unable to reset your password. Check your code and details, then try again.');
        } finally {
            setLoading(false);
        }
    }

    return (
        <WinterLoginScene title={success ? 'You’re all set.' : 'A fresh start.'}
            intro={success ? 'Your account is ready for you.' : 'Enter your code and choose a new password.'}
            variant="recovery" privacy={!success && (loading || !showPassword && password.length > 0)} busy={loading} reaction={success ? 'surprised' : ''}>
            {success ? (
                <div className="winter-recovery-complete" role="status">
                    <CheckCircle2 size={32} aria-hidden="true" />
                    <p>Your password has been updated successfully. You can now sign in.</p>
                    <button className="winter-submit" type="button" onClick={() => navigate('/login')}>
                        Go to sign in <ArrowRight size={17} aria-hidden="true" />
                    </button>
                </div>
            ) : (
                <>
                    <div className="winter-recovery-step" aria-label="Password recovery, step 2 of 2">
                        <KeyRound size={15} aria-hidden="true" /> Step 2 of 2 · Set a new password
                    </div>
                    <form className="winter-form" onSubmit={handleSubmit} aria-busy={loading}>
                        {error && <p className="winter-error" role="alert">{error}</p>}
                        <div className="winter-field">
                            <label htmlFor="reset-email">GUC email address</label>
                            <input id="reset-email" type="email" name="email" autoComplete="email" value={email}
                                onChange={event => setEmail(event.target.value)} required disabled={loading} />
                        </div>
                        <div className="winter-field">
                            <label htmlFor="reset-otp">Reset code</label>
                            <input id="reset-otp" type="text" name="otp" inputMode="numeric" autoComplete="one-time-code"
                                placeholder="Enter your 6-digit code" maxLength={6} value={otp} autoFocus
                                onChange={event => setOtp(event.target.value)} required disabled={loading} />
                        </div>
                        <div className="winter-field">
                            <label htmlFor="reset-password">New password</label>
                            <div className="winter-password">
                                <input id="reset-password" name="password" type={showPassword ? 'text' : 'password'} autoComplete="new-password"
                                    placeholder="Choose a new password" value={password}
                                    onChange={event => setPassword(event.target.value)} required disabled={loading} />
                                <button type="button" aria-label={showPassword ? 'Hide password' : 'Show password'}
                                    aria-pressed={showPassword} onClick={() => setShowPassword(value => !value)} disabled={loading}>
                                    {showPassword ? 'Hide' : 'Show'}
                                </button>
                            </div>
                        </div>
                        <button className="winter-submit" type="submit" disabled={loading}>
                            {loading ? 'Updating password…' : 'Reset password'}
                            {!loading && <ArrowRight size={17} aria-hidden="true" />}
                        </button>
                        <Link className="winter-recovery-back" to="/forgot-password"><ArrowLeft size={15} aria-hidden="true" /> Get a new code</Link>
                    </form>
                </>
            )}
        </WinterLoginScene>
    );
}
