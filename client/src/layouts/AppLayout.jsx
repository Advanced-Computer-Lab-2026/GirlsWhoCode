import "../index.css";

import { Navigate, Outlet } from "react-router-dom";
import AppShell from "../components/layout/AppShell.jsx";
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
    <AppShell user={user} onLogout={logout}>
      <Outlet />
    </AppShell>
  );
}