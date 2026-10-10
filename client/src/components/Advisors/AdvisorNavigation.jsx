import { NavLink } from 'react-router-dom';
import { useAuth } from '../../context/useAuth';
import {
  UserPlus,
  UserMinus,
  UserRoundCog,
  CircleUserRound,
} from 'lucide-react';

export function AdvisorNavigation() {
  const { user } = useAuth();
  const isCoordinator = user?.role === 'COORDINATOR';

  const getLinkClassName = ({ isActive }) =>
    `inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium transition-all ${
      isActive
        ? 'bg-primary text-primary-foreground shadow-xs font-semibold'
        : 'border border-border bg-card text-muted-foreground hover:bg-muted hover:text-foreground'
    }`;

  return (
    <nav
      className="flex flex-wrap items-center gap-2 border-b border-border pb-4"
      aria-label="Advisor management navigation"
    >
      {isCoordinator && (
        <>
          <NavLink
            to="/coordinator/advisors/add"
            className={getLinkClassName}
          >
            <UserPlus className="size-4 shrink-0" aria-hidden="true" />
            Add Advisor
          </NavLink>

          <NavLink
            to="/coordinator/advisors/remove"
            className={getLinkClassName}
          >
            <UserMinus className="size-4 shrink-0" aria-hidden="true" />
            Remove Advisor
          </NavLink>

          <NavLink
            to="/coordinator/advisors/assign"
            className={getLinkClassName}
          >
            <UserRoundCog className="size-4 shrink-0" aria-hidden="true" />
            Assign / Reassign Advisor
          </NavLink>
        </>
      )}

      <NavLink
        to="/profile"
        className={getLinkClassName}
      >
        <CircleUserRound className="size-4 shrink-0" aria-hidden="true" />
        My Profile
      </NavLink>
    </nav>
  );
}
