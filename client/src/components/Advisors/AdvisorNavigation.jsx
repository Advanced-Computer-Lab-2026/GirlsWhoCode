import { NavLink } from 'react-router-dom';

export function AdvisorNavigation() {
  const getLinkClassName = ({ isActive }) =>
    `rounded-md px-4 py-2 text-sm font-medium transition-colors ${
      isActive
        ? 'bg-primary text-primary-foreground'
        : 'border border-border bg-background text-foreground hover:bg-accent'
    }`;

  return (
    <nav className="mt-6 flex flex-wrap gap-3">
      <NavLink
        to="/coordinator/advisors/add"
        className={getLinkClassName}
      >
        Add Advisor
      </NavLink>

      <NavLink
        to="/coordinator/advisors/remove"
        className={getLinkClassName}
      >
        Remove Advisor
      </NavLink>

      <NavLink
        to="/coordinator/advisors/assign"
        className={getLinkClassName}
      >
        Assign / Reassign Advisor
      </NavLink>

      <NavLink
        to="/profile"
        className={getLinkClassName}
      >
        My Profile
      </NavLink>
    </nav>
  );
}
