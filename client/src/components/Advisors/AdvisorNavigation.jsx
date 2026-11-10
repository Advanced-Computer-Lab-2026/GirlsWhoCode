import { NavLink } from "react-router-dom";
import {
  UserPlus,
  UserMinus,
  UserRoundCog,
  ChevronRight,
} from "lucide-react";

import { useAuth } from "../../context/useAuth";

const links = [
  [
    "/coordinator/advisors/add",
    "Add Advisor",
    UserPlus,
  ],
  [
    "/coordinator/advisors/remove",
    "Remove Advisor",
    UserMinus,
  ],
  [
    "/coordinator/advisors/assign",
    "Assign / Reassign Advisor",
    UserRoundCog,
  ],
];

export function AdvisorNavigation() {
  const { user } = useAuth();

  if (user?.role !== "COORDINATOR") {
    return null;
  }

  return (
    <nav
      className="guc-directory-tabs advisor-management-tabs advisor-management-navigation"
      aria-label="Advisor management navigation"
    >
      {links.map(([to, label, Icon]) => (
        <NavLink
          key={to}
          to={to}
          className={({ isActive }) =>
            `guc-directory-tab ${
              isActive
                ? "guc-directory-tab--active"
                : ""
            }`
          }
        >
          <span className="advisor-management-nav-icon" aria-hidden="true">
            <Icon size={21} />
          </span>
          <span className="advisor-management-nav-label">{label}</span>
          <ChevronRight
            size={16}
            className="advisor-management-nav-chevron"
            aria-hidden="true"
          />
        </NavLink>
      ))}
    </nav>
  );
}