import { NavLink } from "react-router-dom";
import {
  UserPlus,
  UserMinus,
  UserRoundCog,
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
      className="guc-directory-tabs advisor-management-tabs"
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
          <Icon size={19} aria-hidden="true" />
          <span>{label}</span>
        </NavLink>
      ))}
    </nav>
  );
}