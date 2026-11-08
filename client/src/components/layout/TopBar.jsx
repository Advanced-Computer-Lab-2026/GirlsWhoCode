
import {
  Bell,
  CircleHelp,
  ChevronDown,
} from "lucide-react";

import { useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";

export default function TopBar({ user }) {
  const navigate = useNavigate();

  const role = user?.role
    ?.split("_")
    .map(
      (part) =>
        part.charAt(0).toUpperCase() +
        part.slice(1).toLowerCase()
    )
    .join(" ") ?? "";

  return (
    <header className="guc-shell-topbar print:hidden">
      <span className="guc-shell-topbar-title">
        GUC Academic Scheduling
      </span>

      <div className="guc-shell-topbar-actions">
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label="Notifications"
          onClick={() => navigate("/notifications")}
          className="guc-topbar-icon-button"
        >
          <Bell size={19} />
        </Button>

        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label="Help"
          onClick={() => navigate("/help")}
          className="guc-topbar-icon-button"
        >
          <CircleHelp size={19} />
        </Button>

        <button
          type="button"
          className="guc-shell-profile"
          onClick={() => navigate("/profile")}
          aria-label="Open profile"
        >
          <span className="guc-shell-avatar">
            {(user?.fullName?.trim()?.[0] ?? "U").toUpperCase()}
          </span>

          <span className="guc-shell-profile-label">
            <strong>{user?.fullName ?? "User"}</strong>
            <small>{role}</small>
          </span>

          <ChevronDown
            size={15}
            aria-hidden="true"
          />
        </button>
      </div>
    </header>
  );
}
