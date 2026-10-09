
import { NavLink } from 'react-router-dom';
import { useAuth } from '../../context/useAuth';
import {
  UserPlus,
  UserMinus,
  UserRoundCog,
} from 'lucide-react';

export function AdvisorNavigation() {
  const { user } = useAuth();
  const isCoordinator = user?.role === 'COORDINATOR';

  const getLinkClassName = ({ isActive }) =>
    `inline-flex items-center gap-2 rounded-md px-4 py-2 text-sm font-medium transition-colors ${
      isActive
        ? 'bg-primary text-primary-foreground'
        : 'border border-border bg-background text-foreground hover:bg-accent'
    }`;

  return (
    <nav
      className="mt-6 flex flex-wrap items-center justify-between gap-3"
      aria-label="Advisor navigation"
    >
      <div className="flex flex-wrap gap-3">
        {isCoordinator && (
          <>
            <NavLink
              to="/coordinator/advisors/add"
              className={getLinkClassName}
            >
              <UserPlus className="h-4 w-4" aria-hidden="true" />
              Add Advisor
            </NavLink>

            <NavLink
              to="/coordinator/advisors/remove"
              className={getLinkClassName}
            >
              <UserMinus className="h-4 w-4" aria-hidden="true" />
              Remove Advisor
            </NavLink>

            <NavLink
              to="/coordinator/advisors/assign"
              className={getLinkClassName}
            >
              <UserRoundCog className="h-4 w-4" aria-hidden="true" />
              Assign / Reassign Advisor
            </NavLink>
          </>
        )}

        <NavLink
          to="/profile"
          className={getLinkClassName}
        >
          My Profile
        </NavLink>
      </div>
    </nav>
  );
}
