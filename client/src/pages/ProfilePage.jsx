import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';

import { Button } from '@/components/ui/button';
import api from '@/lib/api';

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

function ProfileField({ label, value }) {
    return (
        <div className="space-y-1">
            <dt className="text-sm text-muted-foreground">
                {label}
            </dt>

            <dd className="font-medium text-foreground">
                {formatValue(value)}
            </dd>
        </div>
    );
}

export default function ProfilePage() {
    const navigate = useNavigate();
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
                className="flex min-h-[300px] items-center justify-center"
                role="status"
            >
                <p className="text-muted-foreground">
                    Loading your profile...
                </p>
            </div>
        );
    }

    if (error) {
        return (
            <div className="flex min-h-[300px] flex-col items-center justify-center gap-4">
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
            <div className="flex min-h-[300px] items-center justify-center">
                <p className="text-muted-foreground">
                    Profile information is not available.
                </p>
            </div>
        );
    }

    const isStudent = profile.role === 'STUDENT';

    return (
        <main className="mx-auto w-full max-w-5xl space-y-6">
            <div>
                <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => navigate(-1)}
                    className="h-8 gap-1.5 text-xs font-medium"
                >
                    <ArrowLeft className="size-3.5" />
                    Back
                </Button>
            </div>

            <div>
                <h1 className="text-3xl font-semibold tracking-tight">
                    My Profile
                </h1>

                <p className="mt-2 text-sm text-muted-foreground">
                    View your personal and academic information.
                </p>
            </div>

            <section className="space-y-5 rounded-xl border border-border bg-card p-6">
                <div>
                    <h2 className="text-xl font-semibold">
                        General Information
                    </h2>

                    <p className="mt-1 text-sm text-muted-foreground">
                        Your account information.
                    </p>
                </div>

                <div className="border-t border-border pt-5">
                    <dl className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
                        <ProfileField
                            label="Full Name"
                            value={profile.fullName}
                        />

                        <ProfileField
                            label="GUC Email"
                            value={profile.gucEmail}
                        />

                        <ProfileField
                            label="Role"
                            value={profile.role}
                        />
                    </dl>
                </div>
            </section>

            {isStudent && (
                <section className="space-y-5 rounded-xl border border-border bg-card p-6">
                    <div>
                        <h2 className="text-xl font-semibold">
                            Academic Information
                        </h2>

                        <p className="mt-1 text-sm text-muted-foreground">
                            Your current academic and scheduling details.
                        </p>
                    </div>

                    <div className="border-t border-border pt-5">
                        <dl className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
                            <ProfileField
                                label="Student ID"
                                value={
                                    profile.studentNumber
                                }
                            />

                            <ProfileField
                                label="Student Type"
                                value={
                                    profile.studentType
                                }
                            />

                            <ProfileField
                                label="Major"
                                value={profile.major}
                            />

                            <ProfileField
                                label="Current Semester"
                                value={
                                    profile.currentSemester
                                }
                            />

                            <ProfileField
                                label="Academic Standing"
                                value={
                                    profile.academicStanding
                                }
                            />

                            <ProfileField
                                label="Schedule Status"
                                value={
                                    profile.scheduleStatus
                                }
                            />

                            <ProfileField
                                label="Assigned Advisor"
                                value={
                                    profile.assignedAdvisor
                                        ?.fullName ??
                                    'Not Assigned'
                                }
                            />
                        </dl>
                    </div>
                </section>
            )}
        </main>
    );
}