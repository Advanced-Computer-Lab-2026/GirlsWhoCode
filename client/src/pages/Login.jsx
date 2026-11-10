
import { useState } from 'react';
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
import { useAuth } from '../context/useAuth';
import './login.css';

const ROLE_DESTINATIONS = {
    ADVISOR: '/advisor/students',
    NORMAL_STUDENT: '/student/schedule',
    STUDENT: '/student/academic-records',
    ADVISING_STUDENT: '/student/academic-records',
    COORDINATOR: '/coordinator/advisors/assign',
    ADMINISTRATOR: '/admin/academic-terms',
};

function interpretError(error, phase) {
    const status = error.response?.status;
    const code = error.response?.data?.error?.code;

    if (status === 429) {
        return 'Too many attempts. Please wait a little before trying again.';
    }

    if (!error.response || status >= 500 || status === 404) {
        return 'We couldn’t connect to the sign-in service. Please try again shortly.';
    }

    if (phase === 'session') {
        return 'We couldn’t finish signing you in. Please refresh the page and try again.';
    }

    if (code === 'ACCOUNT_INACTIVE') {
        return 'Your account is inactive. Please contact the administrator.';
    }

    if (code === 'INVALID_DOMAIN') {
        return 'Please use your GUC staff or student email address.';
    }

    if (status === 401 || code === 'INVALID_CREDENTIALS') {
        return 'The email or password is incorrect. Please check and try again.';
    }

    if (status === 403) {
        return 'Sign-in is unavailable for this account. Please contact the administrator if this continues.';
    }

    if (status === 400 || status === 422) {
        return 'Please check your email address and password and try again.';
    }

    return 'We couldn’t sign you in. Please try again.';
}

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

    async function handleSubmit(event) {
        event.preventDefault();

        if (loading) return;

        setError('');
        setLoading(true);
        setStage('Signing in…');

        let phase = 'login';

        try {
            const loginResponse = await api.post('/auth/login', {
                email: email.trim().toLowerCase(),
                password,
            });

            const returnedRole = loginResponse.data?.data?.role;

            if (!returnedRole) {
                setError(
                    'We couldn’t finish signing you in. Please try again.',
                );
                return;
            }

            phase = 'session';
            setStage('Verifying your session…');

            const sessionResponse = await api.get('/auth/me');
            const user = sessionResponse.data?.data?.user;

            if (!user?.role || user.role !== returnedRole) {
                setError(
                    'We couldn’t verify your session. Please refresh the page and try again.',
                );
                return;
            }

            const destination = ROLE_DESTINATIONS[user.role];

            if (!destination) {
                setError(
                    'Your account does not have a configured home page. Please contact the administrator.',
                );
                return;
            }

            updateAuth(user);
            navigate(destination, { replace: true });
        } catch (requestError) {
            setError(interpretError(requestError, phase));
        } finally {
            setLoading(false);
            setStage('');
        }
    }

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
                    >
                        {error && (
                            <div
                                role="alert"
                                className="guc-login__error"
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
                                    type="email"
                                    autoComplete="username"
                                    autoCapitalize="none"
                                    spellCheck={false}
                                    value={email}
                                    onChange={(event) => {
                                        setEmail(event.target.value);
                                        setError('');
                                    }}
                                    placeholder="name@guc.edu.eg"
                                    required
                                    disabled={loading}
                                />
                            </div>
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
                                    onChange={(event) => {
                                        setPassword(event.target.value);
                                        setError('');
                                    }}
                                    placeholder="Enter your password"
                                    required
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
