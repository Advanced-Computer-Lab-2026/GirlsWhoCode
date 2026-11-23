import { useState } from 'react';
import { ArrowLeft, ArrowRight, Mail } from 'lucide-react';
import { toast } from 'sonner';
import { Link, useNavigate } from 'react-router-dom';
import api from '../lib/api';
import WinterLoginScene from '../components/winter/WinterLoginScene';

export default function ForgotPassword() {
    const [email, setEmail] = useState('');
    const [error, setError] = useState('');
    const [loading, setLoading] = useState(false);
    const navigate = useNavigate();

    async function handleSubmit(event) {
        event.preventDefault();
        if (loading) return;
        setError('');
        setLoading(true);
        try {
            await api.post('/auth/forgot-password', { email: email.trim() });
            toast.success('If an account exists with this email, a reset code has been sent.');
            navigate(`/reset-password?email=${encodeURIComponent(email.trim())}`);
        } catch {
            // Do not expose API error details or account existence.
            setError('We could not send your request right now. Please try again.');
        } finally {
            setLoading(false);
        }
    }

    return (
        <WinterLoginScene title="Find your way back." intro="A little help getting back to your account." variant="recovery" busy={loading}>
            <div className="winter-recovery-step" aria-label="Password recovery, step 1 of 2">
                <Mail size={15} aria-hidden="true" /> Step 1 of 2 · Get a reset code
            </div>
            <form className="winter-form" onSubmit={handleSubmit} aria-busy={loading}>
                {error && <p className="winter-error" role="alert">{error}</p>}
                <div className="winter-field">
                    <label htmlFor="recovery-email">GUC email address</label>
                    <input id="recovery-email" name="email" type="email" autoComplete="email" inputMode="email" autoCapitalize="none" spellCheck={false}
                        placeholder="email@guc.edu.eg" value={email} onChange={event => { setEmail(event.target.value); setError(''); }} required disabled={loading}/>
                </div>
                <button type="submit" className="winter-submit" disabled={loading}>
                    {loading ? 'Sending your code…' : 'Send reset code'}
                    {!loading && <ArrowRight size={17} aria-hidden="true" />}
                </button>
                <Link className="winter-recovery-back" to="/login"><ArrowLeft size={15} aria-hidden="true" /> Back to sign in</Link>
            </form>
        </WinterLoginScene>
    );
}
