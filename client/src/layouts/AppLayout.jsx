
import { Navigate, Outlet, useMatch } from "react-router-dom";
import Sidebar from "../components/layout/Sidebar.jsx";
import TopBar from "../components/layout/TopBar.jsx";
import WorkspaceSnowfall from "../components/winter/WorkspaceSnowfall.jsx";
import ProfessionalProfile from "../features/profile/ProfessionalProfile.jsx";
import { profilePresentation } from "../features/profile/profilePresentation.js";
import { useAuth } from "../context/useAuth";

export default function AppLayout() {
  const { user, logout, loading } = useAuth();

  const isOwnProfile = useMatch("/profile");

  // VITE_APP_THEME overrides the previous experimental winter boolean.
  // The legacy flag continues to work for teammates who have not switched yet.
  const configuredTheme = import.meta.env.VITE_APP_THEME?.trim().toLowerCase();
  const appTheme = ["classic", "beige", "storybook"].includes(configuredTheme)
    ? configuredTheme
    : import.meta.env.VITE_WINTER_WORKSPACE === "true" ? "storybook" : "classic";
  const warmWorkspace = appTheme !== "classic";

  if (loading && isOwnProfile) {
    return (
      <main
        className="guc-app-layout"
        data-workspace-theme={warmWorkspace ? "winter-light" : undefined}
        data-workspace-variant={warmWorkspace ? appTheme : undefined}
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
      data-workspace-theme={warmWorkspace ? "winter-light" : undefined}
      data-workspace-variant={warmWorkspace ? appTheme : undefined}
    >
      <Sidebar role={user.role} onLogout={logout} />

      <div className="guc-shell-content">
        <TopBar user={user} onLogout={logout} />

        <main className="min-w-0 flex-1 overflow-x-hidden">
          {appTheme === "storybook" && <WorkspaceSnowfall />}
          <div className="guc-shell-page w-full p-4 sm:px-6 sm:py-8 print:p-0">
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  );
}
