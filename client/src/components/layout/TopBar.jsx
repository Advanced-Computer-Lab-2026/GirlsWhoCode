import { Bell, UserRound } from 'lucide-react';
import { useNavigate } from 'react-router-dom';

import { Button } from '@/components/ui/button';

export default function TopBar({
    user,
}) {
    const navigate = useNavigate();

    const formattedRole = user?.role
        ? user.role
              .split(/[_\s]+/)
              .filter(Boolean)
              .map((part) => part.charAt(0).toUpperCase() + part.slice(1).toLowerCase())
              .join(' ')
        : '';

    return (
        <header className="flex h-16 items-center justify-between border-b border-border bg-card px-4 sm:px-6 print:hidden">
            <div className="min-w-0">
                <h1 className="truncate text-base font-semibold text-foreground">
                    GUC Academic Scheduling
                </h1>
            </div>

            <div className="flex items-center gap-2">
                <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label="Notifications"
                    onClick={() => navigate('/notifications')}
                >
                    <Bell className="h-5 w-5" />
                </Button>

                <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label="Profile"
                    onClick={() => navigate('/profile')}
                >
                    <UserRound className="h-5 w-5" />
                </Button>

                <div className="hidden min-w-0 px-2 sm:block">
                    <p className="truncate text-sm font-medium text-foreground">
                        {user?.fullName ?? 'User'}
                    </p>

                    <p className="truncate text-xs text-muted-foreground">
                        {formattedRole}
                    </p>
                </div>

                
            </div>
        </header>
    );
}