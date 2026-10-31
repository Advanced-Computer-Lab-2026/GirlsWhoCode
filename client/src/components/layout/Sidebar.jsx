

import { useState } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { navigationByRole } from './navigation.js';
import LogoutConfirmationDialog from './LogoutConfirmationDialog.jsx';

function SidebarLink({ item, collapsed }) {
    const Icon = item.icon;
    const location = useLocation();

    const isActive = item.matchPrefix
        ? location.pathname.startsWith(item.matchPrefix)
        : item.to === '/'
          ? location.pathname === '/'
          : location.pathname.startsWith(item.to);

    return (
        <NavLink
            to={item.to}
            title={collapsed ? item.label : undefined}
            className={[
                'advisor-nav-link',
                isActive ? 'advisor-nav-link--active' : '',
                collapsed ? 'advisor-nav-link--collapsed' : '',
            ].join(' ')}
        >
            <Icon size={17} strokeWidth={1.8} />
            {!collapsed && <span>{item.label}</span>}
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
    const expanded = !collapsed || hovered;
    const isAdvisor = role?.toUpperCase() === 'ADVISOR';
    const navigationItems = navigationByRole[role] ?? [];

    const formattedRole = role
        ? role
              .split(/[_\s]+/)
              .filter(Boolean)
              .map(
                  (part) =>
                      part.charAt(0).toUpperCase() +
                      part.slice(1).toLowerCase()
              )
              .join(' ')
        : 'User';

    if (!isAdvisor) {
        return (
            <aside className="advisor-sidebar advisor-sidebar--standard">
                <div className="advisor-sidebar-heading">
                    <strong>University Scheduling</strong>
                    <span>{formattedRole}</span>
                </div>

                <nav aria-label="Primary navigation">
                    {navigationItems.map((item) => (
                        <SidebarLink
                            key={item.to}
                            item={item}
                            collapsed={false}
                        />
                    ))}
                </nav>

                <div className="advisor-sidebar-logout">
                    <LogoutConfirmationDialog
                        iconOnly={false}
                        onLogout={onLogout}
                    />
                </div>
            </aside>
        );
    }

    return (
        <aside className="advisor-sidebar advisor-sidebar--guc">
            <div className="advisor-sidebar-content">
                <div className="advisor-sidebar-brand">
                    <img
                        src="/images/guc-logo.png"
                        alt="German University in Cairo"
                    />
                </div>

                <div className="advisor-sidebar-heading">
                    <strong>University Scheduling</strong>
                    <span>Advisor</span>
                </div>

                <nav
                    className="advisor-sidebar-navigation"
                    aria-label="Primary navigation"
                >
                    {navigationItems.map((item) => (
                        <SidebarLink
                            key={item.to}
                            item={item}
                            collapsed={false}
                        />
                    ))}
                </nav>

                <div className="advisor-sidebar-logout">
                    <LogoutConfirmationDialog
                        iconOnly={false}
                        onLogout={onLogout}
                    />
                </div>
            </div>

            <div
                className="advisor-sidebar-campus"
                aria-hidden="true"
            />
        </aside>
    );
}
