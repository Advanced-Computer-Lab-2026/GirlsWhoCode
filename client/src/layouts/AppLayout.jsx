import { Suspense } from 'react';
import { Navigate, Outlet, useLocation } from 'react-router-dom';
import Sidebar from '../components/layout/Sidebar.jsx';
import TopBar from '../components/layout/TopBar.jsx';
import WorkspaceSnowfall from '../components/winter/WorkspaceSnowfall.jsx';
import DestinationSkeleton from '../components/shared/DestinationSkeleton.jsx';
import { SkeletonLine } from '../components/shared/ApprovedSkeletons.jsx';
import { useAuth } from '../context/useAuth';
import { useRoutePreloading } from '../routing/routePreload.js';

// The same shell is used before and after authentication; only the chrome's
// interactive contents change. No authenticated components mount while loading.
function WorkspaceFrame({ sidebar, topbar, children, loading = false }) {
  return <div className="guc-app-layout" data-workspace-theme="winter-light" data-workspace-variant="storybook">
    {sidebar}
    <div className="guc-shell-content">
      {topbar}
      <main className="min-w-0 flex-1 overflow-x-hidden">
        {!loading && <WorkspaceSnowfall/>}
        <div className="guc-shell-page w-full p-4 sm:px-6 sm:py-8 print:p-0">{children}</div>
      </main>
    </div>
  </div>;
}

function LoadingTopBar() {
  return <header className="guc-shell-topbar print:hidden" aria-hidden="true">
    <span className="guc-shell-topbar-title">GUC Academic Scheduling</span>
    <div className="guc-shell-topbar-actions">
      <SkeletonLine width={22} height={22}/>
      <span className="guc-shell-profile"><SkeletonLine width={36} height={36} style={{borderRadius:'50%'}}/><span className="guc-shell-profile-label space-y-2"><SkeletonLine width="7rem"/><SkeletonLine width="4rem" height={10}/></span></span>
    </div>
  </header>;
}

export default function AppLayout() {
  const { user, logout, loading } = useAuth();
  const { pathname } = useLocation();
  useRoutePreloading(loading ? null : user?.role);
  if (loading) {
    return <WorkspaceFrame loading sidebar={<Sidebar loading pathname={pathname}/>} topbar={<LoadingTopBar/>}><DestinationSkeleton/></WorkspaceFrame>;
  }
  if (!user) return <Navigate to="/login" replace/>;
  return <WorkspaceFrame sidebar={<Sidebar role={user.role}/>} topbar={<TopBar user={user} onLogout={logout}/>}>
    <Suspense fallback={<DestinationSkeleton/>}><Outlet/></Suspense>
  </WorkspaceFrame>;
}
