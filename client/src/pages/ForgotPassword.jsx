import { useState } from 'react';
import { ArrowLeft, Mail } from 'lucide-react';
import { toast } from 'sonner';
import { Link, useNavigate } from 'react-router-dom';
import api from '../lib/api';
import WinterLoginScene from '../components/winter/WinterLoginScene';

export default function ForgotPassword() {
    const [email, setEmail] = useState('');
    const [error, setError] = useState('');
    const [emailError, setEmailError] = useState('');
    const [submitted, setSubmitted] = useState(false);
    const [loading, setLoading] = useState(false);
    const navigate = useNavigate();

    function validateEmail(value) {
        const trimmed = value.trim();
        if (!trimmed) return 'Please enter your email address.';
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) return 'Enter a valid email address.';
        return '';
    }

    function handleEmailChange(value) {
        setEmail(value);
        setError('');
        if (submitted) setEmailError(validateEmail(value));
    }

    async function handleSubmit(event) {
        event.preventDefault();
        if (loading) return;
        const submittedEmail = String(new FormData(event.currentTarget).get('email') ?? '');
        setEmail(submittedEmail);
        setSubmitted(true);
        const validationError = validateEmail(submittedEmail);
        setEmailError(validationError);
        if (validationError) return;
        setError('');
        setLoading(true);
        try {
            await api.post('/auth/forgot-password', { email: submittedEmail.trim() });
            toast.success('If an account exists with this email, a reset code has been sent.');
            navigate(`/reset-password?email=${encodeURIComponent(submittedEmail.trim())}`);
        } catch {
            // Do not expose API error details or account existence.
            setError('We could not send your request right now. Please try again.');
        } finally {
            setLoading(false);
        }
    }

    return (
        <WinterLoginScene title="Find your way back." intro="A little help getting back to your account." variant="recovery" busy={loading}>
            <div className="winter-recovery-chapter" role="group" aria-label="Password recovery, step 1 of 2">
                <div className="winter-recovery-chapter-heading">
                    <span className="winter-recovery-chapter-index"><Mail size={15} aria-hidden="true" /> Chapter 01 <span> / 02</span></span>
                    <span className="winter-recovery-chapter-caption">Get a reset code</span>
                </div>
                <div className="winter-recovery-progress" aria-hidden="true">
                    <span className="winter-recovery-progress-filled" />
                    <span />
                </div>
            </div>
            <form className="winter-form" onSubmit={handleSubmit} aria-busy={loading} noValidate>
                {error && <p className="winter-error" role="alert">{error}</p>}
                <div className="winter-field">
                    <label htmlFor="recovery-email">GUC email address</label>
                    <input id="recovery-email" name="email" type="email" autoComplete="email" inputMode="email" autoCapitalize="none" spellCheck={false}
                        placeholder="email@guc.edu.eg" value={email} onChange={event => handleEmailChange(event.target.value)}
                        aria-required="true" aria-invalid={Boolean(emailError)} aria-describedby={emailError ? "recovery-email-error" : undefined} disabled={loading}/>
                    {emailError && <p id="recovery-email-error" className="winter-field-error" role="alert">{emailError}</p>}
                </div>
                <button type="submit" className="winter-submit" disabled={loading}>
                    {loading ? 'Sending your code…' : 'Send reset code'}
                </button>
                <Link className="winter-recovery-back" to="/login"><ArrowLeft size={15} aria-hidden="true" /> Back to sign in</Link>
            </form>
        </WinterLoginScene>
    );
}
