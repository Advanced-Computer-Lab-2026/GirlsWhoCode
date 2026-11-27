import {
    AlertDialog,
    AlertDialogAction,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
    AlertDialogTrigger,
} from '@/components/ui/alert-dialog';

import { Button } from '@/components/ui/button';
import { updateUserAccountStatus } from '@/api/users.js';

import { useState } from 'react';

export default function AccountStatusAction({
    userId,
    accountStatus,
    onUpdated,
}) {
    const [pending, setPending] = useState(false);
    const [error, setError] = useState('');

    const isActive =
        String(accountStatus).toLowerCase() === 'active';

    const nextStatus = isActive ? 'inactive' : 'active';

    async function handleUpdate() {
        if (!userId || pending) return;

        setPending(true);
        setError('');

        try {
            const response = await updateUserAccountStatus(
                userId,
                nextStatus
            );

            onUpdated?.(response.data);
        } catch (requestError) {
            setError(
                requestError?.message ??
                    'Unable to update account status.'
            );
        } finally {
            setPending(false);
        }
    }

    return (
        <div className="space-y-3">
            {isActive ? (
                <AlertDialog>
                    <AlertDialogTrigger asChild>
                        <Button
                            type="button"
                            variant="destructive"
                            disabled={!userId || pending}
                        >
                            {pending
                                ? 'Deactivating...'
                                : 'Deactivate Account'}
                        </Button>
                    </AlertDialogTrigger>

                    <AlertDialogContent className="admin-confirm-dialog">
                        <AlertDialogHeader>
                            <AlertDialogTitle>
                                Deactivate account?
                            </AlertDialogTitle>

                            <AlertDialogDescription>
                                Are you sure you want to deactivate this
                                account? The user will no longer be able
                                to sign in until the account is activated
                                again.
                            </AlertDialogDescription>
                        </AlertDialogHeader>

                        <AlertDialogFooter>
                            <AlertDialogCancel>
                                Cancel
                            </AlertDialogCancel>

                            <AlertDialogAction
                                onClick={handleUpdate}
                                disabled={pending}
                            >
                                {pending
                                    ? 'Deactivating...'
                                    : 'Deactivate'}
                            </AlertDialogAction>
                        </AlertDialogFooter>
                    </AlertDialogContent>
                </AlertDialog>
            ) : (
                <Button
                    type="button"
                    variant="outline"
                    disabled={!userId || pending}
                    onClick={handleUpdate}
                >
                    {pending
                        ? 'Activating...'
                        : 'Activate Account'}
                </Button>
            )}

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