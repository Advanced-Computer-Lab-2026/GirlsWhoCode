import { useState } from 'react';
import { updateUserAccountStatus } from '../../api/users.js';

export default function AccountStatusAction({
    userId,
    accountStatus,
    onUpdated,
}) {
    const [pending, setPending] = useState(false);
    const [error, setError] = useState('');

    const isActive = accountStatus === 'active';
    const nextStatus = isActive ? 'inactive' : 'active';

    async function handleUpdate() {
        setError('');

        if (!userId) {
            setError('User account information is unavailable.');
            return;
        }

        if (isActive) {
            const confirmed = window.confirm(
                'Are you sure you want to deactivate this account?'
            );

            if (!confirmed) {
                return;
            }
        }

        try {
            setPending(true);

            const response = await updateUserAccountStatus(
                userId,
                nextStatus
            );

            onUpdated?.(response.data);
        } catch (err) {
            setError(
                err?.message ||
                    'Unable to update the account status.'
            );
        } finally {
            setPending(false);
        }
    }

    return (
        <div>
            <button
                type="button"
                onClick={handleUpdate}
                disabled={pending || !userId}
            >
                {pending
                    ? 'Updating...'
                    : isActive
                        ? 'Deactivate Account'
                        : 'Activate Account'}
            </button>

            {error && (
                <p role="alert">
                    {error}
                </p>
            )}
        </div>
    );
}