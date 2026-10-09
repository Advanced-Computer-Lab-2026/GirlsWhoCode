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

import { LogOut } from 'lucide-react';

import { Button } from '@/components/ui/button';

export default function LogoutConfirmationDialog({
    onLogout,
    iconOnly = false,
}) {
    return (
        <AlertDialog>
            <AlertDialogTrigger asChild>
                <Button
                    type="button"
                    variant="outline"
                    size={iconOnly ? 'icon' : 'sm'}
                    className={iconOnly ? '' : 'w-full justify-start gap-2'}
                    aria-label="Logout"
                >
                    <LogOut className="h-4 w-4" />

                    {!iconOnly && (
                        <span>
                            Logout
                        </span>
                    )}
                </Button>
            </AlertDialogTrigger>

            <AlertDialogContent>
                <AlertDialogHeader>
                    <AlertDialogTitle>
                        Log out?
                    </AlertDialogTitle>

                    <AlertDialogDescription>
                        Are you sure you want to log out of your account?
                    </AlertDialogDescription>
                </AlertDialogHeader>

                <AlertDialogFooter>
                    <AlertDialogCancel>
                        Cancel
                    </AlertDialogCancel>

                    <AlertDialogAction
                        onClick={onLogout}
                    >
                        Logout
                    </AlertDialogAction>
                </AlertDialogFooter>
            </AlertDialogContent>
        </AlertDialog>
    );
}