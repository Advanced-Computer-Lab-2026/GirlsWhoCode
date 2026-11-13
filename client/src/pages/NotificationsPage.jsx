
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  Bell,
  Inbox,
  LayoutGrid,
  RefreshCw,
} from "lucide-react";

import { Button } from "../components/ui/button.jsx";
import AdvisorPageHeader from "../components/advising/AdvisorPageHeader.jsx";
import { useAuth } from "../context/useAuth";
import {
  listNotifications,
  markNotificationRead,
} from "../api/notifications.js";

/* ==========================================
   HELPERS
   ========================================== */

function formatType(value) {
  return String(value || "Update")
    .replaceAll("_", " ")
    .toLowerCase()
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function formatDate(value) {
  if (!value || Number.isNaN(new Date(value).getTime())) {
    return "Unknown date";
  }

  return new Intl.DateTimeFormat("en-GB", {
    timeZone: "Africa/Cairo",
    day: "numeric",
    month: "short",
  }).format(new Date(value));
}

function getCairoDateKey(value) {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Africa/Cairo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(value);

  const get = (type) =>
    parts.find((part) => part.type === type)?.value;

  return `${get("year")}-${get("month")}-${get("day")}`;
}

function getDateGroup(value) {
  if (!value || Number.isNaN(new Date(value).getTime())) {
    return "EARLIER";
  }

  const now = new Date();
  const today = getCairoDateKey(now);

  const yesterdayDate = new Date(now);
  yesterdayDate.setUTCDate(yesterdayDate.getUTCDate() - 1);

  const yesterday = getCairoDateKey(yesterdayDate);
  const key = getCairoDateKey(new Date(value));

  if (key === today) return "TODAY";
  if (key === yesterday) return "YESTERDAY";

  return "EARLIER";
}

/* ==========================================
   SKELETON COMPONENTS
   ========================================== */

function Skeleton({ className = "" }) {
  return (
    <div
      className={`guc-notifications-skeleton-placeholder ${className}`}
      aria-hidden="true"
    />
  );
}

function NotificationsSkeleton() {
  return (
    <div
      className="guc-notifications-skeleton-list"
      role="status"
      aria-label="Loading notifications"
    >
      <div className="guc-notifications-date-divider">
        <Skeleton className="guc-notifications-skeleton-divider-label" />

        <span
          className="guc-notifications-divider-line"
          aria-hidden="true"
        />
      </div>

      {[1, 2, 3, 4].map((item) => (
        <div
          key={item}
          className="guc-notifications-skeleton-card"
        >
          <Skeleton className="guc-notifications-skeleton-icon" />

          <div className="guc-notifications-skeleton-content">
            <Skeleton className="guc-notifications-skeleton-title" />
            <Skeleton className="guc-notifications-skeleton-description" />
          </div>

          <Skeleton className="guc-notifications-skeleton-date" />
        </div>
      ))}
    </div>
  );
}

/* ==========================================
   NOTIFICATIONS PAGE
   ========================================== */

export default function NotificationsPage() {
  const {
    user,
    loading: authLoading,
    isAuthenticated,
  } = useAuth();

  const [page, setPage] = useState(1);
  const [retry, setRetry] = useState(0);
  const [activeTab, setActiveTab] = useState("all");
  const [pendingIds, setPendingIds] = useState(() => new Set());

  const userKey = user?.id ?? user?._id ?? "";
  const queryKey = `${userKey}:${page}:${retry}`;

  const [resource, setResource] = useState({
    queryKey,
    status: "loading",
    data: [],
    meta: null,
    error: "",
  });

  const result =
    resource.queryKey === queryKey
      ? resource
      : {
          status: "loading",
          data: [],
          meta: null,
          error: "",
        };

  /* ==========================================
     LOAD NOTIFICATIONS
     ========================================== */

  useEffect(() => {
    if (authLoading || !isAuthenticated) return undefined;

    const controller = new AbortController();

    listNotifications({
      page,
      signal: controller.signal,
    })
      .then((response) => {
        if (controller.signal.aborted) return;

        setResource({
          queryKey: `${userKey}:${page}:${retry}`,
          status: "success",
          data: Array.isArray(response.data)
            ? response.data
            : [],
          meta: response.meta,
          error: "",
        });
      })
      .catch((error) => {
        if (
          controller.signal.aborted ||
          error.code === "ERR_CANCELED"
        ) {
          return;
        }

        setResource({
          queryKey: `${userKey}:${page}:${retry}`,
          status: "error",
          data: [],
          meta: null,
          error:
            error.response?.data?.error?.message ||
            "Notifications could not be loaded.",
        });
      });

    return () => controller.abort();
  }, [
    authLoading,
    isAuthenticated,
    userKey,
    page,
    retry,
  ]);

  /* ==========================================
     MARK NOTIFICATION AS READ ON CLICK
     ========================================== */

  async function handleMarkRead(notificationId) {
    const id = String(notificationId);

    if (pendingIds.has(id)) return;

    const originalNotification = resource.data.find(
      (notification) =>
        String(notification.id) === id
    );

    if (
      !originalNotification ||
      originalNotification.isRead
    ) {
      return;
    }

    // Prevent duplicate requests.
    setPendingIds((current) => {
      const next = new Set(current);
      next.add(id);
      return next;
    });

    // Update the notification immediately.
    setResource((current) => {
      if (current.queryKey !== queryKey) {
        return current;
      }

      return {
        ...current,
        error: "",
        data: current.data.map((notification) =>
          String(notification.id) === id
            ? {
                ...notification,
                isRead: true,
                readAt: new Date().toISOString(),
              }
            : notification
        ),
      };
    });

    try {
      const response = await markNotificationRead(
        notificationId
      );

      // Synchronize with the server.
      setResource((current) => {
        if (current.queryKey !== queryKey) {
          return current;
        }

        return {
          ...current,
          data: current.data.map((notification) =>
            String(notification.id) === id
              ? {
                  ...notification,
                  isRead: response.data?.isRead ?? true,
                  readAt:
                    response.data?.readAt ??
                    notification.readAt,
                }
              : notification
          ),
        };
      });

      // Update other components, including the top-bar bell.
      window.dispatchEvent(
        new Event("notifications:updated")
      );
    } catch (error) {
      // Restore unread state if the request fails.
      setResource((current) => {
        if (current.queryKey !== queryKey) {
          return current;
        }

        return {
          ...current,
          data: current.data.map((notification) =>
            String(notification.id) === id
              ? originalNotification
              : notification
          ),
          error:
            error.response?.data?.error?.message ||
            "The notification could not be updated.",
        };
      });
    } finally {
      setPendingIds((current) => {
        const next = new Set(current);
        next.delete(id);
        return next;
      });
    }
  }

  /* ==========================================
     AUTHENTICATION LOADING
     ========================================== */

  if (authLoading) {
    return (
      <main className="guc-notifications-page">
        <div className="guc-notifications-container">
          <AdvisorPageHeader
            eyebrow="ACTIVITY CENTER"
            title="Notifications"
            description="Review updates related to your account and academic workflow."
          />

          <NotificationsSkeleton />
        </div>
      </main>
    );
  }

  if (!isAuthenticated) {
    return (
      <section role="alert">
        Please sign in to view your notifications.{" "}
        <Link to="/login">Go to sign in</Link>
      </section>
    );
  }

  /* ==========================================
     FILTER NOTIFICATIONS
     ========================================== */

  const notifications = result.data;

  const unreadCount = notifications.filter(
    (notification) => !notification.isRead
  ).length;

  const visibleNotifications =
    activeTab === "unread"
      ? notifications.filter(
          (notification) => !notification.isRead
        )
      : notifications;

  /* ==========================================
     GROUP NOTIFICATIONS BY DATE
     ========================================== */

  const groups = [];

  for (const notification of visibleNotifications) {
    const title = getDateGroup(notification.createdAt);

    let group = groups.find(
      (item) => item.title === title
    );

    if (!group) {
      group = {
        title,
        notifications: [],
      };

      groups.push(group);
    }

    group.notifications.push(notification);
  }

  /* ==========================================
     RENDER
     ========================================== */

  return (
    <main className="guc-notifications-page">
      <div className="guc-notifications-container">
        {/* SHARED PAGE HEADER */}

        <AdvisorPageHeader
          eyebrow="ACTIVITY CENTER"
          title="Notifications"
          description={
            result.status === "success"
              ? unreadCount > 0
                ? `You have ${unreadCount} unread notifications on this page.`
                : "You're all caught up."
              : "Review updates related to your account and academic workflow."
          }
        />

        {/* FILTER TABS */}

        <nav
          className="guc-notifications-tabs"
          aria-label="Notification filters"
        >
          <button
            type="button"
            className={`guc-notifications-tab ${
              activeTab === "all"
                ? "guc-notifications-tab--active"
                : ""
            }`}
            onClick={() => setActiveTab("all")}
          >
            <LayoutGrid size={16} />

            <span>All</span>

            {result.status === "success" && (
              <span className="guc-notifications-tab-count">
                {result.meta?.total ?? notifications.length}
              </span>
            )}
          </button>

          <button
            type="button"
            className={`guc-notifications-tab ${
              activeTab === "unread"
                ? "guc-notifications-tab--active"
                : ""
            }`}
            onClick={() => setActiveTab("unread")}
          >
            <Bell size={16} />

            <span>Unread</span>

            {result.status === "success" &&
              unreadCount > 0 && (
                <span className="guc-notifications-tab-count">
                  {unreadCount}
                </span>
              )}
          </button>
        </nav>

        {/* LOADING */}

        {result.status === "loading" && (
          <NotificationsSkeleton />
        )}

        {/* ERROR */}

        {result.status === "error" && (
          <section
            className="guc-notifications-feedback"
            role="alert"
          >
            <p>{result.error}</p>

            <Button
              type="button"
              variant="outline"
              onClick={() =>
                setRetry((value) => value + 1)
              }
            >
              <RefreshCw size={16} />
              Try Again
            </Button>
          </section>
        )}

        {result.status === "success" &&
          result.error && (
            <p
              className="guc-notifications-error"
              role="alert"
            >
              {result.error}
            </p>
          )}

        {/* EMPTY STATE */}

        {result.status === "success" &&
          visibleNotifications.length === 0 && (
            <section
              className="guc-notifications-empty"
              role="status"
            >
              <div className="guc-notifications-empty-icon">
                <Inbox size={28} strokeWidth={1.7} />
              </div>

              <div className="guc-notifications-empty-copy">
                <h2>
                  {activeTab === "unread"
                    ? "You're all caught up!"
                    : "No notifications yet"}
                </h2>

                <p>
                  {activeTab === "unread"
                    ? "You've read all your notifications. New updates will appear here."
                    : "You're up to date. We'll let you know when there's something new."}
                </p>
              </div>

              {activeTab === "unread" && (
                <button
                  type="button"
                  className="guc-notifications-empty-action"
                  onClick={() => setActiveTab("all")}
                >
                  View all notifications
                </button>
              )}
            </section>
          )}

        {/* NOTIFICATION GROUPS */}

        {result.status === "success" &&
          groups.map((group) => (
            <section
              key={group.title}
              className="guc-notifications-group"
            >
              {/* DATE DIVIDER */}

              <div className="guc-notifications-date-divider">
                <span>{group.title}</span>

                <span
                  className="guc-notifications-divider-line"
                  aria-hidden="true"
                />
              </div>

              {/* NOTIFICATION CARDS */}

              <div className="guc-notifications-group-items">
                {group.notifications.map(
                  (notification) => (
                    <article
                      key={notification.id}
                      className={`guc-notification-card ${
                        notification.isRead
                          ? "guc-notification-card--read"
                          : "guc-notification-card--unread"
                      }`}
                      role={
                        !notification.isRead
                          ? "button"
                          : undefined
                      }
                      tabIndex={
                        !notification.isRead ? 0 : undefined
                      }
                      aria-label={
                        !notification.isRead
                          ? `Mark ${formatType(
                              notification.type
                            )} as read`
                          : undefined
                      }
                      aria-disabled={
                        !notification.isRead &&
                        pendingIds.has(
                          String(notification.id)
                        )
                          ? true
                          : undefined
                      }
                      onClick={() => {
                        if (!notification.isRead) {
                          handleMarkRead(notification.id);
                        }
                      }}
                      onKeyDown={(event) => {
                        if (
                          !notification.isRead &&
                          (event.key === "Enter" ||
                            event.key === " ")
                        ) {
                          event.preventDefault();
                          handleMarkRead(notification.id);
                        }
                      }}
                    >
                      {/* ICON */}

                      <div className="guc-notification-icon">
                        <Bell size={20} />
                      </div>

                      {/* CONTENT */}

                      <div className="guc-notification-content">
                        <h2 className="guc-notification-title">
                          {formatType(notification.type)}
                        </h2>

                        <p className="guc-notification-message">
                          {notification.message}
                        </p>
                      </div>

                      {/* DATE */}

                      <div className="guc-notification-right">
                        <time
                          dateTime={notification.createdAt}
                          className="guc-notification-date"
                        >
                          {formatDate(
                            notification.createdAt
                          )}
                        </time>
                      </div>
                    </article>
                  )
                )}
              </div>
            </section>
          ))}

        {/* PAGINATION */}

        {result.status === "success" &&
          result.meta?.totalPages > 1 && (
            <div className="guc-notifications-pagination">
              <span>
                Page {result.meta.page} of{" "}
                {result.meta.totalPages}
              </span>

              <div className="guc-notifications-pagination-buttons">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={page <= 1}
                  onClick={() =>
                    setPage((value) => value - 1)
                  }
                >
                  Previous
                </Button>

                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={
                    page >= result.meta.totalPages
                  }
                  onClick={() =>
                    setPage((value) => value + 1)
                  }
                >
                  Next
                </Button>
              </div>
            </div>
          )}
      </div>
    </main>
  );
}
