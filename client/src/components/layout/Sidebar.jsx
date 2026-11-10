

import { useState } from "react";
import { NavLink, useLocation } from "react-router-dom";
import { Menu, X } from "lucide-react";
import { navigationByRole } from "./navigation.js";
import LogoutConfirmationDialog from "./LogoutConfirmationDialog.jsx";

// This is the original university logo URL from the untouched ACL repository.
const GUC_LOGO =
  "https://commons.wikimedia.org/wiki/Special:FilePath/German_University_in_Cairo_Logo.jpg";

function SidebarLink({ item, onNavigate }) {
  const location = useLocation();
  const Icon = item.icon;

  const active = item.matchPrefix
    ? location.pathname.startsWith(item.matchPrefix)
    : item.to === "/"
      ? location.pathname === "/"
      : location.pathname === item.to ||
        location.pathname.startsWith(`${item.to}/`);

  return (
    <NavLink
      to={item.to}
      onClick={onNavigate}
      title={item.label}
      aria-current={active ? "page" : undefined}
      className={`guc-shell-nav-link ${
        active ? "guc-shell-nav-link--active" : ""
      }`}
    >
      <Icon size={19} strokeWidth={1.9} aria-hidden="true" />
      <span className="guc-shell-nav-label">
        {item.label}
      </span>
    </NavLink>
  );
}

export default function Sidebar({ role, onLogout }) {
  const [expanded, setExpanded] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  const items = navigationByRole[role] ?? [];

  return (
    <>
      <button
        type="button"
        className="guc-shell-mobile-toggle"
        onClick={() => setMobileOpen(true)}
        aria-label="Open navigation"
        aria-expanded={mobileOpen}
      >
        <Menu size={21} />
      </button>

      {mobileOpen && (
        <button
          type="button"
          className="guc-shell-scrim"
          aria-label="Close navigation"
          onClick={() => setMobileOpen(false)}
        />
      )}

      <aside
        className={[
          "guc-shell-sidebar",
          expanded ? "guc-shell-sidebar--expanded" : "",
          mobileOpen ? "guc-shell-sidebar--open" : "",
        ].join(" ")}
        aria-label="Stakeholder navigation"
        onMouseEnter={() => setExpanded(true)}
        onMouseLeave={() => setExpanded(false)}
        onFocus={() => setExpanded(true)}
        onBlur={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget)) {
            setExpanded(false);
          }
        }}
        onKeyDown={(event) => {
          if (event.key === "Escape") setExpanded(false);
        }}
      >
        <div className="guc-shell-brand">
          <div className="guc-shell-brand-logo">
            <img src={GUC_LOGO} alt="German University in Cairo" />
          </div>

          <button
            type="button"
            className="guc-shell-mobile-close"
            aria-label="Close navigation"
            onClick={() => setMobileOpen(false)}
          >
            <X size={20} />
          </button>
        </div>

        <nav
          aria-label="Primary navigation"
          className="guc-shell-navigation"
        >
          {items.map((item) => (
            <SidebarLink
              key={item.to}
              item={item}
              onNavigate={() => {
                setMobileOpen(false);
                setExpanded(false);
              }}
            />
          ))}
        </nav>

        <div className="guc-shell-sidebar-footer">
          <LogoutConfirmationDialog
            onLogout={onLogout}
            iconOnly={!expanded && !mobileOpen}
          />
        </div>
      </aside>
    </>
  );
}
