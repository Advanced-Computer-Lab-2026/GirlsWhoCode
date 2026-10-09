
import { Navigate, NavLink, Outlet } from 'react-router-dom';
import { Button } from '../components/ui/button.jsx';
import { useAuth } from '../context/useAuth';

const navigation = {
    NORMAL_STUDENT: [
        { to: '/student/academic-records', label: 'Academic Records' },
        { to: '/student/schedule', label: 'My Schedule' },
        { to: '/student/my-assigned-advisor', label: 'My Advisor' },
        { to: '/student/wallet', label: 'Wallet' },
        { to: '/notifications', label: 'Notifications' },
    ],

    ADVISING_STUDENT: [
        { to: '/student/academic-records', label: 'Academic Records' },
        { to: '/student/schedule', label: 'My Schedule' },
        {
            to: '/student/scheduling-preferences',
            label: 'Scheduling Preferences',
        },
        { to: '/student/my-assigned-advisor', label: 'My Advisor' },
        { to: '/student/wallet', label: 'Wallet' },
        { to: '/notifications', label: 'Notifications' },
    ],

    ADVISOR: [
        { to: '/advisor/students', label: 'Advising Students' },
        { to: '/notifications', label: 'Notifications' },
    ],

    COORDINATOR: [
        { to: '/coordinator/students', label: 'Students' },
        { to: '/coordinator/advisors/add', label: 'Add Advisor' },
        { to: '/coordinator/advisors/remove', label: 'Remove Advisor' },
        { to: '/coordinator/advisors/assign', label: 'Assign Advisor' },
        { to: '/notifications', label: 'Notifications' },
    ],

    ADMINISTRATOR: [
        { to: '/admin/students', label: 'Students' },
        { to: '/admin/academic-terms', label: 'Academic Terms' },
        { to: '/admin/courses', label: 'Courses' },
        { to: '/notifications', label: 'Notifications' },
    ],
};

function linkClass({ isActive }) {
    return [
        'rounded-md px-3 py-2 text-sm font-medium',
        isActive
            ? 'bg-primary text-primary-foreground'
            : 'text-muted-foreground hover:bg-muted hover:text-foreground',
    ].join(' ');
}

export default function AppLayout() {
    const { user, logout, loading } = useAuth();
    if (loading) return <p>Checking authentication...</p>;
    if (!user) return <Navigate to="/login" replace />;
    const links = navigation[user?.role] ?? [];

    return (
        <div className="min-h-screen bg-background text-foreground">
            <header className="flex items-center justify-between border-b border-border bg-card px-5 py-4">
                <span className="font-semibold">
                    GUC Academic Scheduling
                </span>

                <div className="flex items-center gap-4">
                    <span className="hidden text-sm text-muted-foreground sm:inline">
                        {user?.fullName}
                    </span>

                    <Button
                        type="button"
                        variant="outline"
                        onClick={logout}
                    >
                        Logout
                    </Button>
                </div>
            </header>

            <div className="mx-auto grid max-w-[1700px] gap-4 p-4 md:grid-cols-[220px_minmax(0,1fr)] lg:gap-6">
                <aside className="h-fit rounded-xl border border-border bg-card p-4 md:sticky md:top-4">
                    <p className="mb-3 px-3 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                        {user?.role?.replaceAll('_', ' ') ?? 'Portal'}
                    </p>

                    <nav
                        aria-label="Main navigation"
                        className="flex gap-2 overflow-x-auto md:flex-col"
                    >
                        {links.map((link) => (
                            <NavLink
                                key={link.to}
                                to={link.to}
                                className={linkClass}
                            >
                                {link.label}
                            </NavLink>
                        ))}
                    </nav>
                </aside>

                <main className="min-w-0">
                    <Outlet />
                </main>
            </div>
        </div>
    );
}
