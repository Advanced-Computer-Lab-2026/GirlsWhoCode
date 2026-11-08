import { useEffect, useState } from 'react';

import { ArrowLeft, BookOpen, GraduationCap, LoaderCircle, Mail, UserRound } from 'lucide-react';

import { Button } from '@/components/ui/button';
import api from '@/lib/api';
import './profile.css';

function formatValue(value) {
    if (
        value === null ||
        value === undefined ||
        value === ''
    ) {
        return '—';
    }

    return String(value)
        .split('_')
        .map(
            (part) =>
                part.charAt(0).toUpperCase() +
                part.slice(1).toLowerCase()
        )
        .join(' ');
}

// Keep names, emails and course/major codes exactly as returned by the API.
function ProfileField({ label, value, humanize = false }) {
    const displayValue = humanize
        ? formatValue(value)
        : value === null || value === undefined || value === '' ? '—' : String(value);

    return (
        <div className="acl-profile__field">
            <dt>{label}</dt>
            <dd>{displayValue}</dd>
        </div>
    );
}

function ProfileSection({ title, description, icon: Icon, children }) {
    return (
        <section className="acl-profile__section">
            <header className="acl-profile__section-heading">
                <span className="acl-profile__section-icon" aria-hidden="true">
                    <Icon size={21} />
                </span>
                <div>
                    <h2>{title}</h2>
                    <p>{description}</p>
                </div>
            </header>
            <dl className="acl-profile__fields">{children}</dl>
        </section>
    );
}

export default function ProfilePage() {
    const [profile, setProfile] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);

    useEffect(() => {
        async function fetchProfile() {
            try {
                const response =
                    await api.get('/profile/me');

                setProfile(response.data.data);
            } catch (err) {
                if (err.response?.status === 401) {
                    window.location.href = '/login';
                    return;
                }

                setError(
                    err.message ||
                        'Failed to fetch profile data'
                );
            } finally {
                setLoading(false);
            }
        }

        fetchProfile();
    }, []);

    if (loading) {
        return (
            <div
                className="acl-profile acl-profile__state"
                role="status"
            >
                <LoaderCircle className="acl-profile__spinner" size={24} aria-hidden="true" />
                <p>
                    Loading your profile...
                </p>
            </div>
        );
    }

    if (error) {
        return (
            <div className="acl-profile acl-profile__state">
                <div
                    role="alert"
                    className="font-medium text-destructive"
                >
                    {error}
                </div>

                <Button
                    type="button"
                    onClick={() =>
                        window.location.reload()
                    }
                >
                    Try Again
                </Button>
            </div>
        );
    }

    if (!profile) {
        return (
            <div className="acl-profile acl-profile__state">
                <p className="text-muted-foreground">
                    Profile information is not available.
                </p>
            </div>
        );
    }

    const isStudent = profile.role === 'STUDENT';
    const displayName = profile.fullName?.trim() || 'Your profile';
    const initials = displayName.split(/\s+/).map((part) => part[0]).slice(0, 2).join('').toUpperCase();
    const roleLabel = isStudent && profile.studentType
        ? `${formatValue(profile.studentType)} Student`
        : formatValue(profile.role);

    return (
        <div className="acl-profile">
            

            <header className="acl-profile__page-heading">
                <p className="acl-profile__eyebrow">Your workspace</p>
                <h1>My Profile</h1>
                <p>Your personal details, account information, and academic journey.</p>
            </header>

            <div className="acl-profile__grid">
                <aside className="acl-profile__summary" aria-label="Profile summary">
                    <div className="acl-profile__cover" aria-hidden="true" />
                    <div className="acl-profile__summary-content">
                        <div className="acl-profile__avatar" aria-hidden="true">{initials}</div>
                        <h2>{displayName}</h2>
                        <span className="acl-profile__role">{roleLabel}</span>
                        <p className="acl-profile__email">
                            <Mail size={16} aria-hidden="true" />
                            <span>{profile.gucEmail || '—'}</span>
                        </p>
                        <div className="acl-profile__university">
                            <GraduationCap size={20} aria-hidden="true" />
                            <div>
                                <strong>German University in Cairo</strong>
                                <span>Academic Scheduling System</span>
                            </div>
                        </div>
                    </div>
                </aside>

                <div className="acl-profile__details">
                    <ProfileSection
                        title="General Information"
                        description="Your personal and university account details."
                        icon={UserRound}
                    >
                        <ProfileField label="Full Name" value={profile.fullName} />
                        <ProfileField label="GUC Email" value={profile.gucEmail} />
                        <ProfileField label="Role" value={profile.role} humanize />
                    </ProfileSection>

                    {isStudent && (
                        <ProfileSection
                            title="Academic Information"
                            description="Your current academic and scheduling details."
                            icon={BookOpen}
                        >
                            <ProfileField label="Student ID" value={profile.studentNumber} />
                            <ProfileField label="Student Type" value={profile.studentType} humanize />
                            <ProfileField label="Major" value={profile.major} />
                            <ProfileField label="Current Semester" value={profile.currentSemester} />
                            <ProfileField label="Academic Standing" value={profile.academicStanding} humanize />
                            <ProfileField label="Schedule Status" value={profile.scheduleStatus} humanize />
                            <ProfileField label="Assigned Advisor" value={profile.assignedAdvisor?.fullName ?? 'Not Assigned'} />
                        </ProfileSection>
                    )}

                </div>
            </div>
        </div>
    );
}
