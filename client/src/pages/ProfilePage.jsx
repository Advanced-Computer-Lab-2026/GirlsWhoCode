import { useEffect, useState } from 'react';

import { Button } from '@/components/ui/button';
import { useAuth } from '@/context/useAuth';
import api from '@/lib/api';
import { useStudentWorkflowRevision } from '../features/advising-directory/useStudentWorkflowRevision.js';
import ProfessionalProfile from '../features/profile/ProfessionalProfile.jsx';
import { profilePresentation } from '../features/profile/profilePresentation.js';

export default function ProfilePage() {
    const workflowRevision = useStudentWorkflowRevision();
    const { user } = useAuth();

    const [profile, setProfile] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);

    useEffect(() => {
        const controller = new AbortController();
        async function fetchProfile() {
            setLoading(true);
            setError(null);
            try {
                const response = await api.get('/profile/me', { signal: controller.signal });
                if (controller.signal.aborted) return;
                setProfile(response.data.data);
            } catch (err) {
                if (controller.signal.aborted) return;
                if (err.response?.status === 401) {
                    window.location.href = '/login';
                    return;
                }

                setError(
                    err.message ||
                        'Failed to fetch profile data'
                );
            } finally {
                if (!controller.signal.aborted) setLoading(false);
            }
        }

        fetchProfile();
        return () => controller.abort();
    }, [workflowRevision]);

    if (loading) {
        return <ProfessionalProfile {...profilePresentation(user)} loading />;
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

    return <ProfessionalProfile {...profilePresentation(profile)} />;
}
