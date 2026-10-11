import { useState } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { ChevronLeft, ChevronRight } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { navigationByRole } from './navigation.js';
import LogoutConfirmationDialog from './LogoutConfirmationDialog.jsx';

function SidebarLink({ item, collapsed }) {
    const Icon = item.icon;
    const location = useLocation();

    const isMatch = item.matchPrefix
        ? location.pathname.startsWith(item.matchPrefix)
        : item.to === '/'
          ? location.pathname === '/'
          : location.pathname.startsWith(item.to);

    return (
        <NavLink
            to={item.to}
            className={({ isActive: navLinkActive }) => {
                const isActive = item.matchPrefix ? isMatch : navLinkActive || isMatch;

                return [
                    'flex items-center rounded-md px-3 py-2 text-sm font-medium transition-colors',
                    'hover:bg-muted hover:text-foreground',
                    isActive
                        ? 'bg-muted text-foreground'
                        : 'text-muted-foreground',
                    collapsed ? 'justify-center' : 'gap-3',
                ].join(' ');
            }}
            title={collapsed ? item.label : undefined}
        >
            <Icon className="h-5 w-5 shrink-0" />

            {!collapsed && (
                <span className="truncate">
                    {item.label}
                </span>
            )}
        </NavLink>
    );
}

export default function Sidebar({
    role,
    collapsed,
    onToggle,
    onLogout,
}) {
    const [hovered, setHovered] = useState(false);

    const isExpanded = !collapsed || hovered;
    const navigationItems = navigationByRole[role] ?? [];

    const formattedRole = role
        ? role
              .split(/[_\s]+/)
              .filter(Boolean)
              .map((part) => part.charAt(0).toUpperCase() + part.slice(1).toLowerCase())
              .join(' ')
        : 'User';

    return (
        <aside
            onMouseEnter={() => setHovered(true)}
            onMouseLeave={() => setHovered(false)}
            className={[
                'flex min-h-screen flex-col border-r border-border bg-card transition-[width] duration-200 print:hidden',
                isExpanded ? 'w-64' : 'w-16',
            ].join(' ')}
        >
            <div className="flex h-16 items-center justify-between border-b border-border px-3">
                {isExpanded && (
                    <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-foreground">
                            University Scheduling
                        </p>

                        <p className="truncate text-xs text-muted-foreground">
                            {formattedRole}
                        </p>
                    </div>
                )}

                <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    onClick={onToggle}
                    aria-label={
                        collapsed
                            ? 'Expand sidebar'
                            : 'Collapse sidebar'
                    }
                >
                    {collapsed ? (
                        <ChevronRight className="h-5 w-5" />
                    ) : (
                        <ChevronLeft className="h-5 w-5" />
                    )}
                </Button>
            </div>

            <nav
                    className="space-y-1 p-3"
                    aria-label="Primary navigation"
                >
                {navigationItems.map((item) => (
                    <SidebarLink
                        key={item.to}
                        item={item}
                        collapsed={!isExpanded}
                    />
                ))}
            </nav>

            <div className="mt-auto border-t border-border p-3">
                <LogoutConfirmationDialog
                    iconOnly={!isExpanded}
                    onLogout={onLogout}
                />
            </div>
        </aside>
    );
}