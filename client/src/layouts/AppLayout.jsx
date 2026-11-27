
import { Navigate, Outlet, useMatch } from "react-router-dom";
import Sidebar from "../components/layout/Sidebar.jsx";
import TopBar from "../components/layout/TopBar.jsx";
import WorkspaceSnowfall from "../components/winter/WorkspaceSnowfall.jsx";
import ProfessionalProfile from "../features/profile/ProfessionalProfile.jsx";
import { profilePresentation } from "../features/profile/profilePresentation.js";
import { useAuth } from "../context/useAuth";
import { useRoutePreloading } from "../routing/routePreload.js";

export default function AppLayout() {
  const { user, logout, loading } = useAuth();
  // Starts only once authentication has resolved a role.
  useRoutePreloading(loading ? null : user?.role);

  const isOwnProfile = useMatch("/profile");

  if (loading && isOwnProfile) {
    return (
      <main
        className="guc-app-layout"
        data-workspace-theme="winter-light"
        data-workspace-variant="storybook"
      >
        <div className="guc-shell-page w-full p-4 sm:px-6 sm:py-8 print:p-0">
          <ProfessionalProfile {...profilePresentation(user)} loading />
        </div>
      </main>
    );
  }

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
    <div
      className="guc-app-layout"
      data-workspace-theme="winter-light"
      data-workspace-variant="storybook"
    >
      <Sidebar role={user.role} />

      <div className="guc-shell-content">
        <TopBar user={user} onLogout={logout} />

        <main className="min-w-0 flex-1 overflow-x-hidden">
          <WorkspaceSnowfall />
          <div className="guc-shell-page w-full p-4 sm:px-6 sm:py-8 print:p-0">
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  );
}
