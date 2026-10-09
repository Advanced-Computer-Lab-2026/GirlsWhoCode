import { useState } from 'react';
import { Button } from '@/components/ui/button';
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
        <div className="space-y-2">
            <Button
                type="button"
                variant={isActive ? 'destructive' : 'default'}
                onClick={handleUpdate}
                disabled={pending || !userId}
            >
                {pending
                    ? 'Updating...'
                    : isActive
                        ? 'Deactivate Account'
                        : 'Activate Account'}
            </Button>

            {error && (
                <p
                    role="alert"
                    className="text-sm text-destructive"
                >
                    {error}
                </p>
            )}
        </div>
    );
}