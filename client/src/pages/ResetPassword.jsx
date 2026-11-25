import { useState } from 'react';
import { toast } from 'sonner';
import { ArrowLeft, ArrowRight, KeyRound, CheckCircle2 } from 'lucide-react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import api from '../lib/api';
import WinterLoginScene from '../components/winter/WinterLoginScene';

export default function ResetPassword() {
    const [searchParams] = useSearchParams();
    const navigate = useNavigate();
    // The email comes from step 1; keep it for API requests without showing a redundant field.
    const email = searchParams.get('email') || '';
    const [otp, setOtp] = useState('');
    const [password, setPassword] = useState('');
    const [showPassword, setShowPassword] = useState(false);
    const [error, setError] = useState('');
    const [fieldErrors, setFieldErrors] = useState({});
    const [submitted, setSubmitted] = useState(false);
    const [success, setSuccess] = useState(false);
    const [loading, setLoading] = useState(false);
    const [resending, setResending] = useState(false);

    async function handleResend() {
        if (loading || resending) return;
        const recipient = email.trim();
        if (!recipient) {
            toast.error('Request a reset code first to continue.');
            return;
        }
        setResending(true);
        try {
            await api.post('/auth/forgot-password', { email: recipient });
            toast.success('If an account exists with this email, a new reset code has been sent.');
        } catch {
            toast.error('We could not resend your code right now. Please try again.');
        } finally {
            setResending(false);
        }
    }

    function validateField(name, value) {
        if (name === 'otp') {
            if (!value.trim()) return 'Please enter your reset code.';
            if (!/^\d{6}$/.test(value.trim())) return 'Enter the 6-digit reset code.';
        }
        if (name === 'password') {
            if (!value) return 'Please enter a new password.';
            if (value.length < 6) return 'Password must be at least 6 characters.';
        }
        return '';
    }

    function editField(name, value) {
        if (name === 'otp') setOtp(value); else setPassword(value);
        setError('');
        if (submitted) {
            setFieldErrors(previous => ({ ...previous, [name]: validateField(name, value) }));
        }
    }


    async function handleSubmit(event) {
        event.preventDefault();
        if (loading || resending) return;
        const form = new FormData(event.currentTarget);
        const submittedOtp = String(form.get('otp') ?? '');
        const submittedPassword = String(form.get('password') ?? '');
        setOtp(submittedOtp);
        setPassword(submittedPassword);
        setSubmitted(true);
        const nextErrors = { otp: validateField('otp', submittedOtp), password: validateField('password', submittedPassword) };
        setFieldErrors(nextErrors);
        if (nextErrors.otp || nextErrors.password) return;
        if (!email.trim()) {
            setError('Please request a reset code first.');
            return;
        }
        setError('');
        setLoading(true);
        try {
            await api.post('/auth/reset-password', { email: email.trim(), otp: submittedOtp.trim(), password: submittedPassword });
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
                    <div className="winter-recovery-chapter" role="group" aria-label="Password recovery, step 2 of 2">
                        <div className="winter-recovery-chapter-heading">
                            <span className="winter-recovery-chapter-index"><KeyRound size={15} aria-hidden="true" /> Chapter 02 <span> / 02</span></span>
                            <span className="winter-recovery-chapter-caption">Set a new password</span>
                        </div>
                        <div className="winter-recovery-progress" aria-hidden="true">
                            <span className="winter-recovery-progress-filled" />
                            <span className="winter-recovery-progress-filled" />
                        </div>
                    </div>
                    <form className="winter-form" onSubmit={handleSubmit} aria-busy={loading} noValidate>
                        {error && <p className="winter-error" role="alert">{error}</p>}
                        {!email.trim() && (
                            <p className="winter-error" role="alert">
                                Please request a reset code first. <Link to="/forgot-password">Start recovery</Link>
                            </p>
                        )}
                        <div className="winter-field">
                            <label htmlFor="reset-otp">Reset code</label>
                            <input id="reset-otp" type="text" name="otp" inputMode="numeric" autoComplete="one-time-code"
                                placeholder="Enter your 6-digit code" maxLength={6} value={otp} autoFocus
                                onChange={event => editField('otp', event.target.value)}
                                aria-required="true" aria-invalid={Boolean(fieldErrors.otp)}
                                aria-describedby={fieldErrors.otp ? "reset-otp-error" : undefined} disabled={loading || resending} />
                            {fieldErrors.otp && <p className="winter-field-error" role="alert" id="reset-otp-error">{fieldErrors.otp}</p>}
                        </div>
                        <div className="winter-field">
                            <label htmlFor="reset-password">New password</label>
                            <div className="winter-password">
                                <input id="reset-password" name="password" type={showPassword ? 'text' : 'password'} autoComplete="new-password"
                                    placeholder="Choose a new password" value={password}
                                    onChange={event => editField('password', event.target.value)}
                                    aria-required="true" aria-invalid={Boolean(fieldErrors.password)}
                                    aria-describedby={fieldErrors.password ? "reset-password-error" : undefined} disabled={loading || resending} />
                                <button type="button" aria-label={showPassword ? 'Hide password' : 'Show password'}
                                    aria-pressed={showPassword} onClick={() => setShowPassword(value => !value)} disabled={loading || resending}>
                                    {showPassword ? 'Hide' : 'Show'}
                                </button>
                            </div>
                            {fieldErrors.password && <p className="winter-field-error" role="alert" id="reset-password-error">{fieldErrors.password}</p>}
                        </div>
                        <button className="winter-submit" type="submit" disabled={loading || resending || !email.trim()}>
                            {loading ? 'Updating password…' : 'Reset password'}
                        </button>
                        <div className="winter-recovery-actions">
                            <button className="winter-recovery-back" type="button" onClick={handleResend}
                                disabled={loading || resending || !email.trim()}>
                                {resending ? 'Resending code…' : (<>Didn't get a code? <span className="winter-resend-link">Click to resend</span></>)}
                            </button>
                            <Link className="winter-recovery-back" to="/login">
                                <ArrowLeft size={15} aria-hidden="true" /> Back to sign in
                            </Link>
                        </div>
                    </form>
                </>
            )}
        </WinterLoginScene>
    );
}
