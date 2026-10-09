import { useState } from 'react';
import { Outlet } from 'react-router-dom';

import Sidebar from '../components/layout/Sidebar.jsx';
import TopBar from '../components/layout/TopBar.jsx';
import { useAuth } from '../context/AuthContext.jsx';

export default function AppLayout() {
    const { user, logout } = useAuth();
    const [sidebarCollapsed, setSidebarCollapsed] = useState(false);

    function handleSidebarToggle() {
        setSidebarCollapsed((current) => !current);
    }

    return (
        <div className="flex min-h-screen bg-background text-foreground">
            <Sidebar
                role={user?.role}
                collapsed={sidebarCollapsed}
                onToggle={handleSidebarToggle}
                onLogout={logout}
            />

            <div className="flex min-w-0 flex-1 flex-col">
                <TopBar user={user} />

                <main className="min-w-0 flex-1 overflow-x-hidden">
                    <div className="mx-auto w-full max-w-[1700px] p-4 sm:p-6 lg:p-8">
                        <Outlet />
                    </div>
                </main>
            </div>
        </div>
    );
}