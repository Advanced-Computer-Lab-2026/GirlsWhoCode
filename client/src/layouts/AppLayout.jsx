
import { Navigate, Outlet } from "react-router-dom";
import Sidebar from "../components/layout/Sidebar.jsx";
import TopBar from "../components/layout/TopBar.jsx";
import { useAuth } from "../context/useAuth";

export default function AppLayout() {
  const { user, logout, loading } = useAuth();

  if (loading) {
    return (
      <p className="p-8 text-foreground">
        Checking authentication...
      </p>
    );
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  return (
    <div className="guc-app-layout">
      <Sidebar role={user.role} onLogout={logout} />

      <div className="guc-shell-content">
        <TopBar user={user} onLogout={logout} />

        <main className="min-w-0 flex-1 overflow-x-hidden">
          <div className="guc-shell-page w-full p-4 sm:px-6 sm:py-8 print:p-0">
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  );
}
