

import { useEffect, useState } from "react";
import { NavLink, useLocation } from "react-router-dom";
import {
  CalendarCog,
  ChevronDown,
  GraduationCap,
  Inbox,
  LayoutDashboard,
  Menu,
  Settings,
  X,
} from "lucide-react";
import { navigationByRole } from "./navigation.js";

// This is the original university logo URL from the untouched ACL repository.
const GUC_LOGO =
  "https://commons.wikimedia.org/wiki/Special:FilePath/German_University_in_Cairo_Logo.jpg";

const GROUP_ICONS = {
  Requests: Inbox,
  Scheduling: CalendarCog,
  "Student Affairs": LayoutDashboard,
  Graduation: GraduationCap,
};

function isItemActive(item, pathname) {
  return item.matchPrefix
    ? pathname.startsWith(item.matchPrefix)
    : item.to === "/"
      ? pathname === "/"
      : pathname === item.to || pathname.startsWith(`${item.to}/`);
}

// Turns the flat item list into ordered entries: single links or dropdown groups.
function buildEntries(items) {
  const entries = [];
  for (const item of items) {
    if (!item.group) {
      entries.push({ type: "link", item });
      continue;
    }
    const last = entries[entries.length - 1];
    if (last?.type === "group" && last.name === item.group) {
      last.items.push(item);
    } else {
      entries.push({ type: "group", name: item.group, items: [item] });
    }
  }
  return entries;
}

function SidebarGroup({ entry, showItems, onNavigate }) {
  const location = useLocation();
  const Icon = GROUP_ICONS[entry.name] ?? Settings;
  const hasActive = entry.items.some((item) =>
    isItemActive(item, location.pathname)
  );
  const [open, setOpen] = useState(hasActive);
  const isOpen = open;

  // Open the group when navigating into it, but let the user close it freely.
  useEffect(() => {
    if (hasActive) setOpen(true);
  }, [hasActive]);
  const panelId = `nav-group-${entry.name.replace(/\W+/g, "-").toLowerCase()}`;

  return (
    <div className="guc-shell-nav-group">
      <button
        type="button"
        className={`guc-shell-nav-link guc-shell-nav-group-toggle ${
          hasActive ? "guc-shell-nav-link--active" : ""
        }`}
        title={entry.name}
        aria-expanded={isOpen}
        aria-controls={panelId}
        onClick={() => setOpen(!isOpen)}
      >
        <Icon size={19} strokeWidth={1.9} aria-hidden="true" />
        <span className="guc-shell-nav-label">{entry.name}</span>
        <ChevronDown
          size={15}
          aria-hidden="true"
          className={`guc-shell-nav-chevron guc-shell-nav-label ${
            isOpen ? "guc-shell-nav-chevron--open" : ""
          }`}
        />
      </button>
      <div
        className={`guc-shell-nav-group-collapsible ${
          isOpen && showItems ? "guc-shell-nav-group-collapsible--open" : ""
        }`}
        aria-hidden={!isOpen || !showItems}
      >
        <div className="guc-shell-nav-group-collapsible-inner">
          <div id={panelId} className="guc-shell-nav-group-items">
            {entry.items.map((item) => (
              <SidebarLink key={item.to} item={item} onNavigate={onNavigate} />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

function SidebarLink({ item, onNavigate }) {
  const location = useLocation();
  const Icon = item.icon;

  const active = isItemActive(item, location.pathname);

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

export default function Sidebar({ role, loading = false, pathname = "" }) {
  const [expanded, setExpanded] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  const items = navigationByRole[role] ?? [];

  if (loading) {
    // Destination hints select public navigation geometry, never permissions.
    const hint = pathname.startsWith('/advisor/') ? 'ADVISOR'
      : pathname.startsWith('/coordinator/') ? 'COORDINATOR'
      : pathname.startsWith('/admin/') ? 'ADMINISTRATOR'
      : pathname === '/student/registered-courses' || pathname.startsWith('/student/request-schedule-swap') || pathname === '/student/swap-requests' ? 'NORMAL_STUDENT'
      : pathname.startsWith('/student/') && pathname !== '/student/schedule' ? 'ADVISING_STUDENT' : null;
    const entries = hint ? buildEntries(navigationByRole[hint] ?? []) : [];
    return <aside className="guc-shell-sidebar" aria-hidden="true" inert>
      <div className="guc-shell-brand"><div className="guc-shell-brand-logo"><img src={GUC_LOGO} alt="" /></div></div>
      <nav className="guc-shell-navigation">
        {entries.length ? entries.map((entry, index) => {
          const Icon = entry.type === 'group' ? GROUP_ICONS[entry.name] ?? Settings : entry.item.icon;
          return <span key={index} className="guc-shell-nav-link"><Icon size={19} strokeWidth={1.9} aria-hidden="true"/></span>;
        }) : Array.from({length:5}, (_, i) => <span key={i} className="guc-shell-nav-link"><span className="acl-skeleton-line" style={{width:19,height:19}}/></span>)}
      </nav>
    </aside>;
  }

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
          {buildEntries(items).map((entry) => {
            const handleNavigate = () => {
              setMobileOpen(false);
              setExpanded(false);
            };

            return entry.type === "group" ? (
              <SidebarGroup
                key={entry.name}
                entry={entry}
                showItems={expanded || mobileOpen}
                onNavigate={handleNavigate}
              />
            ) : (
              <SidebarLink
                key={entry.item.to}
                item={entry.item}
                onNavigate={handleNavigate}
              />
            );
          })}
        </nav>

      </aside>
    </>
  );
}
