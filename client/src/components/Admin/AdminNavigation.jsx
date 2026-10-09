import { NavLink } from 'react-router-dom';

export function AdminNavigation() {
  const getLinkClassName = ({ isActive }) =>
    `rounded-md px-4 py-2 text-sm font-medium transition-colors ${
      isActive
        ? 'bg-primary text-primary-foreground'
        : 'border border-border bg-background text-foreground hover:bg-accent'
    }`;

  return (
    <nav className="mt-6 flex flex-wrap items-center justify-between gap-3">
      <div className="flex flex-wrap gap-3">
        <NavLink
          to="/admin/academic-terms"
          className={getLinkClassName}
        >
          Academic Terms
        </NavLink>

        <NavLink to="/admin/courses" className={getLinkClassName}>
          Courses
        </NavLink>

        <NavLink to="/profile" className={getLinkClassName}>
          My Profile
        </NavLink>
      </div>
    </nav>
  );
}