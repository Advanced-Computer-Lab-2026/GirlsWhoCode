import { useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { Bell, ChevronDown, CircleHelp, Menu, GraduationCap, ShieldCheck, UserRoundCog, X } from "lucide-react";

import { navigationByRole } from "./navigation.js";
import LogoutConfirmationDialog from "./LogoutConfirmationDialog.jsx";
import "./app-shell.css";

// Shared presentation for all roles; navigation and session actions stay in ACL.
export default function AppShell({ user, onLogout, children }) {
  const [expanded, setExpanded] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const menuButtonRef = useRef(null);
  const location = useLocation();
  const navigate = useNavigate();
  const items = navigationByRole[user.role] ?? [];
  const roleLabel = (user.role ?? "")
    .split("_")
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1).toLowerCase())
    .join(" ");
  const WorkspaceIcon = user.role === "ADMINISTRATOR"
    ? ShieldCheck
    : user.role === "COORDINATOR" || user.role === "ADVISOR"
      ? UserRoundCog
      : GraduationCap;
  const displayName = user.fullName?.trim() || "User";
  const initials = displayName.split(/\s+/).map((part) => part[0]).slice(0, 2).join("").toUpperCase();

  function closeMobileNavigation() {
    setMobileOpen(false);
    setExpanded(false);
    menuButtonRef.current?.focus();
  }

  return (
    <div className={`acl-app-shell${user.role === "ADVISOR" ? " advisor-app" : ""}`}>
      <header className="acl-hub-topbar">
        <div className="acl-hub-brand">
          <button
            ref={menuButtonRef}
            type="button"
            className="acl-hub-icon-button acl-hub-menu-toggle"
            aria-label={mobileOpen ? "Close navigation" : "Open navigation"}
            aria-controls="app-navigation"
            aria-expanded={mobileOpen}
            onClick={() => setMobileOpen((current) => !current)}
          >
            {mobileOpen ? <X size={20} /> : <Menu size={20} />}
          </button>
          <div className="acl-hub-workspace-icon" aria-hidden="true">
            <WorkspaceIcon size={24} />
          </div>
          <div className="acl-hub-brand-copy">
            <p className="acl-hub-title">GUC Academic Scheduling</p>
            <p className="acl-hub-subtitle">{roleLabel} Workspace</p>
          </div>
        </div>

        <div className="acl-hub-topbar-actions">
          <button type="button" className="acl-hub-icon-button" aria-label="Notifications" title="Notifications" onClick={() => navigate("/notifications")}>
            <Bell size={20} />
          </button>
          <button type="button" className="acl-hub-icon-button" aria-label="Help" title="Help" onClick={() => navigate("/help")}>
            <CircleHelp size={20} />
          </button>
          <Link to="/profile" className="acl-hub-profile" aria-label={`Open profile for ${displayName}`}>
            <span className="acl-hub-avatar" aria-hidden="true">{initials}</span>
            <span className="acl-hub-profile-copy">
              <strong>{displayName}</strong>
              <small>{roleLabel}</small>
            </span>
            <ChevronDown className="acl-hub-profile-chevron" size={15} aria-hidden="true" />
          </Link>
        </div>
      </header>

      {mobileOpen && (
        <button type="button" className="acl-hub-scrim" aria-label="Close navigation" onClick={closeMobileNavigation} />
      )}

      <aside
        id="app-navigation"
        className={`acl-hub-sidebar${expanded ? " acl-hub-sidebar--expanded" : ""}${mobileOpen ? " acl-hub-sidebar--mobile-open" : ""}`}
        aria-label="Workspace navigation"
        onMouseEnter={() => setExpanded(true)}
        onMouseLeave={() => setExpanded(false)}
        onFocusCapture={() => setExpanded(true)}
        onBlurCapture={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget)) setExpanded(false);
        }}
        onKeyDown={(event) => {
          if (event.key === "Escape" && mobileOpen) closeMobileNavigation();
        }}
      >
        <div className="acl-hub-sidebar-inner">
          <nav aria-label="Primary navigation" className="acl-hub-navigation">
            {items.map((item) => {
              const Icon = item.icon;
              const active = item.matchPrefix
                ? location.pathname.startsWith(item.matchPrefix)
                : location.pathname === item.to || location.pathname.startsWith(`${item.to}/`);

              return (
                <Link
                  key={item.to}
                  to={item.to}
                  className={`acl-hub-nav-link${active ? " acl-hub-nav-link--active" : ""}`}
                  aria-label={item.label}
                  aria-current={active ? "page" : undefined}
                  title={item.label}
                  onClick={() => {
                    setMobileOpen(false);
                    setExpanded(false);
                  }}
                >
                  <Icon size={20} aria-hidden="true" />
                  <span className="acl-hub-nav-label">{item.label}</span>
                  {active && <span className="acl-hub-active-dot" aria-hidden="true" />}
                </Link>
              );
            })}
          </nav>

          <div className="acl-hub-sidebar-footer">
            <LogoutConfirmationDialog onLogout={onLogout} iconOnly={!expanded && !mobileOpen} />
          </div>
        </div>
      </aside>

      <div className="acl-hub-content">
        <main className="min-w-0 flex-1 overflow-x-hidden">
          <div className="w-full p-4 sm:px-6 sm:py-8 print:p-0">{children}</div>
        </main>
      </div>
    </div>
  );
}
