import { NavLink, Outlet } from 'react-router-dom';

function linkClass({ isActive }) {
  return [
    'rounded-md px-3 py-2 text-sm font-medium',
    isActive
      ? 'bg-primary text-primary-foreground'
      : 'text-muted-foreground hover:bg-muted hover:text-foreground',
  ].join(' ');
}

export default function StudentLayout() {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <div className="mx-auto grid max-w-[1700px] gap-4 p-4 md:grid-cols-[220px_minmax(0,1fr)] lg:gap-6">
        <aside className="h-fit rounded-xl border border-border bg-card p-4 md:sticky md:top-4">
          <p className="mb-3 px-3 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            Student portal
          </p>

          <nav
            aria-label="Student navigation"
            className="flex gap-2 overflow-x-auto md:flex-col"
          >
            <NavLink to="/student/academic-records" className={linkClass}>
              Academic Records
            </NavLink>
            <NavLink to="/student/schedule" className={linkClass}>
              My Schedule
            </NavLink>
          </nav>
        </aside>

        <div className="min-w-0">
          <Outlet />
        </div>
      </div>
    </div>
  );
}