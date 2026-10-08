
import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

export default function AdminRoute() {
  const { user, isAuthenticated, loading } = useAuth();
  const location = useLocation();

  // Wait until AuthContext finishes checking the current session.
  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background text-foreground">
        <p className="text-sm text-muted-foreground">
          Checking authentication...
        </p>
      </div>
    );
  }

  // Users without an authenticated session must log in.
  if (!isAuthenticated || !user) {
    return (
      <Navigate
        to="/login"
        state={{ from: location }}
        replace
      />
    );
  }

  // Only Administrators can access these pages.
  if (user.role !== 'ADMINISTRATOR') {
    return (
      <main className="flex min-h-screen flex-col items-center justify-center gap-3 bg-background px-6 text-center text-foreground">
        <h1 className="text-2xl font-semibold">
          Access Denied
        </h1>
        <p className="text-sm text-muted-foreground">
          You do not have permission to access this page.
        </p>
      </main>
    );
  }

  // Authenticated Administrator: render the requested child route.
  return <Outlet />;
}
