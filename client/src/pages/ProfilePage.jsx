import React, { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import api from '@/lib/api';

export default function ProfilePage() {
    const [profile, setProfile] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);

    useEffect(() => {
        async function fetchProfile() {
            try {
                const response = await api.get('/profile/me');
                setProfile(response.data.data);
            } catch (err) {
                if (err.response?.status === 401) {
                    window.location.href = '/login';
                } else {
                    setError(err.message || 'Failed to fetch profile data');
                }
            } finally {
                setLoading(false);
            }
        }
        fetchProfile();
    }, []);

    if (loading) {
        return (
            <div className="flex items-center justify-center min-h-screen">
                <p role="status" className="text-muted-foreground">Loading your profile...</p>
            </div>
        );
    }

    if (error) {
        return (
            <div className="flex flex-col items-center justify-center min-h-screen gap-4">
                <div role="alert" className="text-destructive font-medium">
                    {error}
                </div>
                <Button onClick={() => window.location.reload()}>Try Again</Button>
            </div>
        );
    }

    if (!profile) {
        return (
            <div className="flex items-center justify-center min-h-screen">
                <p>Profile information is not available.</p>
            </div>
        );
    }

    return (
        <main className="min-h-screen bg-background px-8 py-12 text-foreground">
            <div className="max-w-2xl mx-auto space-y-6">
                <h1 className="text-3xl font-semibold tracking-tight">My Profile</h1>

                <section className="space-y-4">
                    <h2 className="text-xl font-medium border-b pb-2">General Information</h2>
                    <dl className="grid gap-4 sm:grid-cols-2">
                        {[
                            ['Full Name', profile.fullName],
                            ['GUC Email', profile.gucEmail],
                            ['Role', profile.role],
                        ].map(([label, value]) => (
                            <div key={label}>
                                <dt className="text-sm text-muted-foreground">{label}</dt>
                                <dd className="font-medium">{value}</dd>
                            </div>
                        ))}
                    </dl>
                </section>

                {profile.role === 'STUDENT' && (
                    <section className="space-y-4">
                        <h2 className="text-xl font-medium border-b pb-2">Academic Details</h2>
                        <dl className="grid gap-4 sm:grid-cols-2">
                            {[
                                ['Student ID', profile.studentNumber],
                                ['Student Type', profile.studentType],
                                ['Major', profile.major],
                                ['Current Semester', profile.currentSemester],
                                ['Academic Standing', profile.academicStanding],
                                ['Schedule Status', profile.scheduleStatus],
                                ['Assigned Advisor', profile.assignedAdvisor
                                    ? `${profile.assignedAdvisor.fullName} (${profile.assignedAdvisor.gucEmail})`
                                    : 'Not Assigned'
                                ],
                            ].map(([label, value]) => (
                                <div key={label}>
                                    <dt className="text-sm text-muted-foreground">{label}</dt>
                                    <dd className="font-medium">{value}</dd>
                                </div>
                            ))}
                        </dl>
                    </section>
                )}
            </div>
        </main>
    );
}
