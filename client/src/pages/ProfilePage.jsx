import { useEffect, useRef, useState } from 'react';

import { Button } from '@/components/ui/button';
import { useAuth } from '@/context/useAuth';
import api from '@/lib/api';
import { useStudentWorkflowRevision } from '../features/advising-directory/useStudentWorkflowRevision.js';
import ProfessionalProfile from '../features/profile/ProfessionalProfile.jsx';
import { profilePresentation } from '../features/profile/profilePresentation.js';

export default function ProfilePage() {
    const { user } = useAuth();
    return <OwnProfile key={user?.gucEmail} user={user} />;
}

function OwnProfile({ user }) {
    const workflowRevision = useStudentWorkflowRevision();
    const { updateProfilePicture } = useAuth();

    const [profile, setProfile] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);
    const pictureVersion = useRef(0);
    const email = user?.gucEmail;

    useEffect(() => {
        const controller = new AbortController();
        const requestPictureVersion = pictureVersion.current;
        async function fetchProfile() {
            setLoading(true);
            setError(null);
            try {
                const response = await api.get('/profile/me', { signal: controller.signal });
                if (controller.signal.aborted) return;
                const nextProfile = response.data.data;
                setProfile(current => requestPictureVersion === pictureVersion.current
                    ? nextProfile
                    : { ...nextProfile, profilePicture: current?.profilePicture });
                if (requestPictureVersion === pictureVersion.current && nextProfile?.gucEmail === email) {
                    updateProfilePicture(email, nextProfile.profilePicture);
                }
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
    }, [workflowRevision, email, updateProfilePicture]);

    if (loading && !profile) {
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

    function pictureSaved(picture) {
        pictureVersion.current += 1;
        setProfile(current => ({ ...current, profilePicture: picture }));
        updateProfilePicture(email, picture);
    }

    return <ProfessionalProfile
        {...profilePresentation(profile)}
        picture={profile.profilePicture}
        pictureAccount={email}
        onPictureSaved={pictureSaved}
    />;
}
