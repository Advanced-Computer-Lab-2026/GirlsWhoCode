import PageLoadingFallback from './shared/PageLoadingFallback.jsx';
import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../context/useAuth';

export default function RoleGuard({ roles = [] }) {
  const { user, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return <PageLoadingFallback />;
  }

  if (!user) {
    return (
      <Navigate
        to="/login"
        state={{ from: location }}
        replace
      />
    );
  }

  if (!roles.includes(user.role)) {
    return (
      <main role="alert" className="p-8">
        <h1 className="text-2xl font-semibold">Access Denied</h1>
        <p>You do not have permission to access this page.</p>
      </main>
    );
  }

  return <Outlet />;
}