
import { useEffect, useState } from "react";
import { Bell, ChevronDown } from "lucide-react";
import { useNavigate } from "react-router-dom";

import { Button } from "@/components/ui/button";
import { getUnreadNotificationCount } from "@/api/notifications";

export default function TopBar({ user }) {
  const navigate = useNavigate();

  const [hasUnread, setHasUnread] = useState(false);

  useEffect(() => {
    const controller = new AbortController();

    async function refreshUnread() {
      try {
        const count = await getUnreadNotificationCount({
          signal: controller.signal,
        });

        console.log("Unread notification count:", count);

        if (!controller.signal.aborted) {
          setHasUnread(Number(count) > 0);
        }
      } catch (error) {
        if (
          controller.signal.aborted ||
          error.code === "ERR_CANCELED"
        ) {
          return;
        }

        console.error(
          "Failed to check unread notifications:",
          error.response?.status,
          error.response?.data ?? error.message
        );
      }
    }

    function handleVisibilityChange() {
      if (document.visibilityState === "visible") {
        refreshUnread();
      }
    }

    function handleNotificationsUpdated() {
      refreshUnread();
    }

    // Check when the top bar first loads.
    refreshUnread();

    // Check every 30 seconds for new notifications.
    const interval = window.setInterval(
      refreshUnread,
      30000
    );

    // Check when the user returns to the browser tab.
    document.addEventListener(
      "visibilitychange",
      handleVisibilityChange
    );

    // Check immediately after a notification is marked as read.
    window.addEventListener(
      "notifications:updated",
      handleNotificationsUpdated
    );

    return () => {
      controller.abort();
      window.clearInterval(interval);

      document.removeEventListener(
        "visibilitychange",
        handleVisibilityChange
      );

      window.removeEventListener(
        "notifications:updated",
        handleNotificationsUpdated
      );
    };
  }, []);

  const role =
    user?.role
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
        {/* Notifications Bell */}
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label={
            hasUnread
              ? "Notifications, unread notifications available"
              : "Notifications"
          }
          onClick={() => navigate("/notifications")}
          className="guc-topbar-icon-button"
          style={{
            position: "relative",
            overflow: "visible",
          }}
        >
          <Bell size={19} strokeWidth={2.7} />

          {/* Orange dot when unread notifications exist */}
          {hasUnread && (
            <span
              aria-hidden="true"
              style={{
                position: "absolute",
                top: "4px",
                right: "5px",
                width: "10px",
                height: "10px",
                backgroundColor: "#FD7400",
                border: "2px solid white",
                borderRadius: "50%",
                pointerEvents: "none",
                zIndex: 2,
              }}
            />
          )}
        </Button>

        <span
          className="guc-topbar-divider"
          aria-hidden="true"
        />

        {/* User Profile */}
        <button
          type="button"
          className="guc-shell-profile"
          onClick={() => navigate("/profile")}
          aria-label="Open profile"
        >
          <span className="guc-shell-avatar">
            {(
              user?.fullName?.trim()?.[0] ?? "U"
            ).toUpperCase()}
          </span>

          <span className="guc-shell-profile-label">
            <strong>
              {user?.fullName ?? "User"}
            </strong>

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
