import { useEffect, useRef, useState } from 'react';
import WinterLoginScene from '../components/winter/WinterLoginScene';

import { Link, useNavigate } from 'react-router-dom';
import {
    GraduationCap,
    CalendarDays,
    FileText,
    UsersRound,
    Mail,
    LockKeyhole,
    Eye,
    EyeOff,
    ArrowRight,
} from 'lucide-react';

import api from '../lib/api';
import { authenticate, validateLogin } from '../lib/loginFlow.js';
import { useAuth } from '../context/useAuth';

const WINTER_ENABLED = import.meta.env.VITE_WINTER_LOGIN === 'true';

const features = [
    {
        icon: CalendarDays,
        title: 'Manage Schedules',
        description: 'View and plan your courses',
    },
    {
        icon: FileText,
        title: 'Stay Informed',
        description: 'Get the latest academic updates',
    },
    {
        icon: UsersRound,
        title: 'Connect with Advisors',
        description: 'Receive guidance and support',
    },
];

export default function Login() {
    const navigate = useNavigate();
    const { login: updateAuth } = useAuth();

    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [showPassword, setShowPassword] = useState(false);
    const [loading, setLoading] = useState(false);
    const [stage, setStage] = useState('');
    const [error, setError] = useState('');
    const [fields, setFields] = useState({});
    const touched = useRef({});
    const [errorKind, setErrorKind] = useState('');
    const emailInput = useRef(null);
    const passwordInput = useRef(null);
    const feedbackRef = useRef(null);
    const focusFeedback = useRef(false);
    useEffect(() => {
        if (loading || !focusFeedback.current) return;
        focusFeedback.current = false;
        if (fields.email) emailInput.current?.focus();
        else if (fields.password) passwordInput.current?.focus();
        else if (error) feedbackRef.current?.focus();
    }, [fields, error, loading]);
    const [passwordFocused, setPasswordFocused] = useState(false);
    const [caps, setCaps] = useState(false);
    const [reaction, setReaction] = useState('');
    const reactionTimer = useRef(null);
    const submitting = useRef(false);
    useEffect(() => () => clearTimeout(reactionTimer.current), []);

    function reactTo(mood) {
        clearTimeout(reactionTimer.current);
        setReaction(mood);
        reactionTimer.current = setTimeout(() => setReaction(''), 2500);
    }


    function editField(name, value) {
        if (name === 'email') setEmail(value); else setPassword(value);
        if (touched.current[name]) {
            const next = validateLogin(name === 'email' ? value : email, name === 'password' ? value : password);
            setFields(previous => ({ ...previous, [name]: next[name] }));
        }
        setError(''); setErrorKind(''); setReaction('');
    }

    function validateField(name, value) {
        touched.current[name] = true;
        const next = validateLogin(name === 'email' ? value : email, name === 'password' ? value : password);
        setFields(previous => ({ ...previous, [name]: next[name] }));
    }

    async function handleSubmit(event) {
        event.preventDefault();
        if (submitting.current) return;
        // Read actual form values so browser/password-manager autofill is supported.
        const form = new FormData(event.currentTarget);
        const submittedEmail = String(form.get('email') ?? '');
        const submittedPassword = String(form.get('password') ?? '');
        setEmail(submittedEmail); setPassword(submittedPassword);
        const invalid = validateLogin(submittedEmail, submittedPassword);
        touched.current = { email: true, password: true };
        setFields(invalid); setError(''); setErrorKind('');
        if (Object.keys(invalid).length) { focusFeedback.current = true; return; }
        submitting.current = true;
        clearTimeout(reactionTimer.current);
        setReaction(''); setShowPassword(false); setCaps(false); setPasswordFocused(false);
        setLoading(true); setStage('Signing in…');
        try {
            const result = await authenticate(api, submittedEmail, submittedPassword, setStage);
            if (result.feedback) {
                const { message, kind, fields: invalidFields } = result.feedback;
                focusFeedback.current = true;
                setError(message); setErrorKind(kind); setFields(invalidFields);
                if (kind === 'credentials') reactTo('mad');
                return;
            }
            if (WINTER_ENABLED) window.dispatchEvent(new Event("winter:verified-arrival"));
            updateAuth(result.user);
            navigate(result.destination, { replace: true });
        } catch {
            focusFeedback.current = true;
            setError('Sign-in could not be completed. Please try again.');
            setErrorKind('service');
        } finally {
            submitting.current = false; setLoading(false); setStage('');
        }
    }

    if (WINTER_ENABLED) return (
        <WinterLoginScene privacy={showPassword || passwordFocused || loading} caps={caps && passwordFocused && !showPassword} reaction={reaction} busy={loading}>
            <form data-login-revision="03" className="winter-form" onSubmit={handleSubmit} aria-busy={loading} noValidate>
                {error && <div ref={feedbackRef} tabIndex={-1} className="winter-error" role="alert" data-kind={errorKind}>{error}</div>}
                <div className="winter-field">
                    <label htmlFor="login-email">Email address</label>
                    <input id="login-email" name="email" type="text" inputMode="email" autoComplete="username" autoCapitalize="none" spellCheck={false}
                        ref={emailInput} aria-invalid={Boolean(fields.email)} aria-describedby={fields.email ? "winter-email-error" : undefined} value={email} onChange={e => editField("email", e.target.value)} onBlur={e => validateField("email", e.target.value)} placeholder="Enter your email address" aria-required="true" disabled={loading}/>
                    {fields.email && <p className="winter-field-error" role="alert" id="winter-email-error">{fields.email}</p>}
                </div>
                <div className="winter-field" onFocus={() => { setPasswordFocused(true); setReaction(''); }}
                    onBlur={e => { if (!e.currentTarget.contains(e.relatedTarget)) { setPasswordFocused(false); setCaps(false); } }}>
                    <div className="winter-label-row"><label htmlFor="login-password">Password</label><Link to="/forgot-password">Forgot password?</Link></div>
                    <div className="winter-password">
                        <input id="login-password" name="password" type={showPassword ? 'text' : 'password'} autoComplete="current-password" value={password}
                            ref={passwordInput} aria-invalid={Boolean(fields.password)} onChange={e => editField("password", e.target.value)} onBlur={e => validateField("password", e.target.value)}
                            onKeyDown={e => setCaps(e.getModifierState('CapsLock'))} onKeyUp={e => setCaps(e.getModifierState('CapsLock'))}
                            aria-describedby={[caps && 'winter-caps', fields.password && 'winter-password-error'].filter(Boolean).join(' ') || undefined} placeholder="Enter your password" aria-required="true" disabled={loading}/>
                        <button type="button" aria-pressed={showPassword} aria-label={showPassword ? 'Hide password' : 'Show password'} disabled={loading}
                            onClick={() => setShowPassword(v => !v)}>{showPassword ? 'Hide' : 'Show'}</button>
                    </div>
                    {fields.password && <p className="winter-field-error" role="alert" id="winter-password-error">{fields.password}</p>}
                    {caps && <p className="winter-caps" id="winter-caps">Caps Lock is on.</p>}
                </div>
                <button className="winter-submit" type="submit" disabled={loading}>{loading ? stage : 'Sign in'}{!loading && <ArrowRight size={17} aria-hidden="true"/>}</button>
                <p className="sr-only" role="status">{loading ? stage : ''}</p>
            </form>
        </WinterLoginScene>
    );

    return (
        <main className="guc-login">
            {/* LEFT SIDE */}
            <section
                className="guc-login__intro"
                aria-label="About the Academic Scheduling System"
            >
                <div className="guc-login__intro-content">
                    

                    <div className="guc-login__welcome">
                        <h1 className="guc-login__title">
                            <span>Academic</span>
                            <span>Scheduling System</span>
                        </h1>

                        <p className="guc-login__tagline">
                            Plan your academic journey with ease.
                        </p>

                        <div className="guc-login__features">
                            {features.map((feature) => {
                                const Icon = feature.icon;

                                return (
                                    <div
                                        className="guc-login__feature"
                                        key={feature.title}
                                    >
                                        <div className="guc-login__feature-icon">
                                            <Icon
                                                size={19}
                                                strokeWidth={1.8}
                                                aria-hidden="true"
                                            />
                                        </div>

                                        <div>
                                            <h2>{feature.title}</h2>
                                            <p>{feature.description}</p>
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    </div>
                </div>

                <div
                    className="guc-login__campus"
                    aria-hidden="true"
                />
            </section>

            {/* RIGHT SIDE */}
            <section className="guc-login__form-section">
                <div className="guc-login__card">
                    <div className="guc-login__brand">
                        <span className="guc-login__brand-icon" aria-hidden="true">
                            <GraduationCap size={28} />
                        </span>
                        <span>GUC Academic Scheduling</span>
                    </div>

                    <div className="guc-login__card-heading">
                        <p className="guc-login__eyebrow">
                            University workspace
                        </p>

                        <h2>Welcome <span>back</span></h2>

                        <p>
                            Enter your university credentials to continue
                        </p>
                    </div>

                    <form
                        onSubmit={handleSubmit}
                        aria-busy={loading}
                        className="guc-login__form"
                        noValidate
                    >
                        {error && (
                            <div
                                role="alert"
                                className="guc-login__error" ref={feedbackRef} tabIndex={-1}
                            >
                                {error}
                            </div>
                        )}

                        <div className="guc-login__field">
                            <label htmlFor="login-email">
                                GUC Email Address
                            </label>

                            <div className="guc-login__input-wrap">
                                <Mail
                                    size={18}
                                    strokeWidth={1.8}
                                    aria-hidden="true"
                                />

                                <input
                                    id="login-email"
                                    name="email"
                                    type="text" inputMode="email"
                                    autoComplete="username"
                                    autoCapitalize="none"
                                    spellCheck={false}
                                    value={email}
                                    ref={emailInput}
                                    aria-invalid={Boolean(fields.email)}
                                    aria-describedby={fields.email ? 'classic-email-error' : undefined}
                                    onChange={event => editField('email', event.target.value)}
                                    onBlur={event => validateField('email', event.target.value)}
                                    placeholder="name@guc.edu.eg"
                                    aria-required="true"
                                    disabled={loading}
                                />
                            </div>
                            {fields.email && <p className="guc-login__inline-error" id="classic-email-error" role="alert">{fields.email}</p>}
                        </div>

                        <div className="guc-login__field">
                            <div className="guc-login__field-heading">
                                <label htmlFor="login-password">
                                    Password
                                </label>

                                <Link to="/forgot-password">
                                    Forgot password?
                                </Link>
                            </div>

                            <div className="guc-login__input-wrap">
                                <LockKeyhole
                                    size={18}
                                    strokeWidth={1.8}
                                    aria-hidden="true"
                                />

                                <input
                                    id="login-password"
                                    name="password"
                                    type={
                                        showPassword
                                            ? 'text'
                                            : 'password'
                                    }
                                    autoComplete="current-password"
                                    value={password}
                                    ref={passwordInput}
                                    aria-invalid={Boolean(fields.password)}
                                    aria-describedby={fields.password ? 'classic-password-error' : undefined}
                                    onChange={event => editField('password', event.target.value)}
                                    onBlur={event => validateField('password', event.target.value)}
                                    placeholder="Enter your password"
                                    aria-required="true"
                                    disabled={loading}
                                />

                                <button
                                    className="guc-login__visibility"
                                    type="button"
                                    disabled={loading}
                                    aria-label={
                                        showPassword
                                            ? 'Hide password'
                                            : 'Show password'
                                    }
                                    aria-pressed={showPassword}
                                    onClick={() =>
                                        setShowPassword(
                                            (previous) => !previous,
                                        )
                                    }
                                >
                                    {showPassword ? (
                                        <EyeOff size={18} />
                                    ) : (
                                        <Eye size={18} />
                                    )}
                                </button>
                            </div>
                            {fields.password && <p className="guc-login__inline-error" id="classic-password-error" role="alert">{fields.password}</p>}
                        </div>

                        <button
                            className="guc-login__submit"
                            type="submit"
                            disabled={loading}
                        >
                            <span>
                                {loading ? stage : 'Sign In'}
                            </span>

                            {!loading && (
                                <ArrowRight
                                    size={18}
                                    aria-hidden="true"
                                />
                            )}
                        </button>

                        <p role="status" className="sr-only">
                            {loading ? stage : ''}
                        </p>
                    </form>
                </div>
            </section>
        </main>
    );
}
