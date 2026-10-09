import { Bell, UserRound } from 'lucide-react';
import { Link } from 'react-router-dom';

import { Button } from '@/components/ui/button';

export default function TopBar({
    user,
}) {
    return (
        <header className="flex h-16 items-center justify-between border-b border-border bg-card px-4 sm:px-6">
            <div className="min-w-0">
                <h1 className="truncate text-base font-semibold text-foreground">
                    GUC Academic Scheduling
                </h1>
            </div>

            <div className="flex items-center gap-2">
                <Button
                    asChild
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label="Notifications"
                >
                    <Link to="/notifications">
                        <Bell className="h-5 w-5" />
                    </Link>
                </Button>

                <Button
                    asChild
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label="Profile"
                >
                    <Link to="/profile">
                        <UserRound className="h-5 w-5" />
                    </Link>
                </Button>

                <div className="hidden min-w-0 px-2 sm:block">
                    <p className="truncate text-sm font-medium text-foreground">
                        {user?.fullName ?? 'User'}
                    </p>

                    <p className="truncate text-xs text-muted-foreground">
                        {user?.role?.replaceAll('_', ' ') ?? ''}
                    </p>
                </div>

                
            </div>
        </header>
    );
}