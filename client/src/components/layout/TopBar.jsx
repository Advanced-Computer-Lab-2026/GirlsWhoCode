import AdvisingChatShortcut from "../../features/advising-connect/AdvisingChatShortcut.jsx";
import MochiCopilot from "../../features/mochi/MochiCopilot.jsx";
import { logoutFeedback } from "../../lib/logoutFlow.js";

import { useEffect, useRef, useState } from "react";
import { useWinterMotion } from "../winter/winterMotion";
import {
  Bell,
  ChevronDown,
  ChevronRight,
  LogOut,
  WalletCards,
  UserRound,
} from "lucide-react";
import { useNavigate } from "react-router-dom";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
} from "@/components/ui/dropdown-menu";
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogCancel,
  AlertDialogAction,
} from "@/components/ui/alert-dialog";
import ProfilePicture from "@/features/profile/ProfilePicture.jsx";
import { peekUnreadCount, requestUnreadCount } from "@/features/notifications/unreadCount.js";
import { setMochiMuted, useMochiMuted } from "@/features/mochi/mochiPrefs.js";

import { useNewNotificationAlerts } from "../../features/notifications/useNewNotificationAlerts.js";

export default function TopBar({ user, onLogout }) {
  const navigate = useNavigate();
  const [notificationMuted, toggleNotificationSound] = useNewNotificationAlerts(user?.id ?? user?._id ?? user?.gucEmail, navigate);
  const [motionPaused, setMotionPaused] = useWinterMotion();
  const mochiMuted = useMochiMuted();

  const [unreadCount, setUnreadCount] = useState(() => peekUnreadCount(user) ?? 0);
  const [logoutOpen, setLogoutOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [logoutError, setLogoutError] = useState("");
  const logoutPending = useRef(false);

  const notificationAccount = user?.id ?? user?._id ?? user?.gucEmail;

  useEffect(() => {
    // Start from the shared saved count so a remount never hides an existing badge.
    setUnreadCount(peekUnreadCount(user) ?? 0);
    if (!notificationAccount) return;
    const controller = new AbortController();
    let running = false;
    let queued = false;
    let request = null;
    controller.signal.addEventListener("abort", () => request?.release());

    async function refreshUnread(force = false) {
      if (controller.signal.aborted || document.hidden) return;
      if (running) { if (force) queued = true; return; }
      running = true;
      try {
        request = requestUnreadCount(user);
        const count = await request.promise;

        if (!controller.signal.aborted && count !== null) {
          setUnreadCount(count);
        }
      } catch (error) {
        if (
          controller.signal.aborted ||
          error.code === "ERR_CANCELED" ||
          error.name === "AbortError" ||
          error.name === "CanceledError"
        ) {
          return;
        }

        console.error(
          "Failed to check unread notifications:",
          error.response?.status,
          error.response?.data ?? error.message
        );
      } finally {
        request?.release();
        request = null;
        running = false;
        if (queued && !controller.signal.aborted) {
          queued = false;
          refreshUnread();
        }
      }
    }

    function handleVisibilityChange() {
      if (document.visibilityState === "visible") {
        refreshUnread();
      }
    }

    function handleNotificationsUpdated() {
      refreshUnread(true);
    }

    refreshUnread();

    const interval = window.setInterval(
      refreshUnread,
      30000
    );

    document.addEventListener(
      "visibilitychange",
      handleVisibilityChange
    );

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
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `notificationAccount` identifies `user`
  }, [notificationAccount]);

  const role =
    user?.role
      ?.split("_")
      .map(
        (part) =>
          part.charAt(0).toUpperCase() +
          part.slice(1).toLowerCase()
      )
      .join(" ") ?? "";

  const initial = (
    user?.fullName?.trim()?.[0] ?? "U"
  ).toUpperCase();

  const picture = user?.profilePicture;

  function openLogoutDialog() {
    setLogoutError("");
    setLogoutOpen(true);
  }

  function handleLogoutDialogChange(open) {
    if (logoutPending.current) return;

    setLogoutOpen(open);

    if (!open) {
      setLogoutError("");
    }
  }

  async function handleLogout() {
    if (logoutPending.current) return;

    if (typeof onLogout !== "function") {
      setLogoutError(
        "Logout is unavailable. The authentication handler is missing."
      );
      console.error(
        "TopBar: onLogout was not provided."
      );
      return;
    }

    logoutPending.current = true;
    setLoggingOut(true);
    setLogoutError("");

    try {
      await onLogout();

      // On success, AuthContext should clear the user
      // and redirect to /login.
      setLogoutOpen(false);
    } catch (error) {
      setLogoutError(logoutFeedback(error));
    } finally {
      logoutPending.current = false;
      setLoggingOut(false);
    }
  }

  return (
    <header className="guc-shell-topbar print:hidden">
      <span className="guc-shell-topbar-title">
        GUC Academic Scheduling
      </span>

      <div className="guc-shell-topbar-actions">
        <AdvisingChatShortcut user={user} />
        <MochiCopilot preview />
        {/* Notifications */}
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label={
            unreadCount > 0
              ? `Notifications, ${unreadCount} unread`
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

          {/* The count is announced through the button label. */}
          {unreadCount > 0 && (
            <span
              className="guc-topbar-unread-badge"
              style={{
                position: "absolute",
                top: "1px",
                right: "1px",
                minWidth: "18px",
                height: "18px",
                padding: "0 5px",
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
                boxSizing: "border-box",
                backgroundColor: "var(--directory-espresso-mint)",
                color: "var(--directory-espresso-header)",
                boxShadow: "0 0 0 2px var(--directory-espresso-row-odd)",
                borderRadius: "999px",
                fontSize: "10px",
                fontWeight: 700,
                lineHeight: 1,
                fontVariantNumeric: "tabular-nums",
                pointerEvents: "none",
                zIndex: 2,
              }}
            >
              {unreadCount > 99 ? "99+" : unreadCount}
            </span>
          )}
        </Button>

        <span
          className="guc-topbar-divider"
          aria-hidden="true"
        />

        {/* Profile dropdown */}
        <DropdownMenu>
          <DropdownMenuTrigger
            className="guc-shell-profile"
            aria-label="Account menu"
          >
            <span className="guc-shell-avatar" data-profile-picture={picture ? true : undefined}>
              <ProfilePicture picture={picture}>{initial}</ProfilePicture>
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
          </DropdownMenuTrigger>

          <DropdownMenuContent
            align="end"
            className="wallet-account-menu w-[min(430px,calc(100vw-24px))] rounded-[20px] border border-slate-200 bg-white p-4 shadow-xl"
          >
            {/* Account identity */}
            <div className="flex items-center gap-4 border-b border-slate-200 px-3 py-3 pb-5">
              <span className="flex size-14 shrink-0 items-center justify-center rounded-full bg-orange-50 text-xl font-bold text-amber-700" data-profile-picture={picture ? true : undefined}>
                <ProfilePicture picture={picture}>{initial}</ProfilePicture>
              </span>

              <div className="min-w-0">
                <p className="truncate font-bold text-slate-800">
                  {user?.fullName ?? "User"}
                </p>

                <p className="text-sm text-slate-500">
                  {role} · GUC
                </p>
              </div>
            </div>

            <div className="px-2 pb-2 pt-4 text-[11px] font-bold uppercase tracking-[.14em] text-slate-400">
              My account
            </div>

            {/* Profile */}
            <DropdownMenuItem
              onClick={() => navigate("/profile")}
              className="flex cursor-pointer items-center gap-4 rounded-xl px-3 py-3 text-slate-700"
            >
              <UserRound className="size-5 shrink-0 text-slate-500" />

              <span className="flex-1">
                <span className="block font-semibold">
                  My profile
                </span>

                <span className="block text-xs font-normal text-slate-500">
                  Personal and academic details
                </span>
              </span>

              <ChevronRight className="size-4 text-slate-400" />
            </DropdownMenuItem>

            {/* Wallet: Advising Students only */}
            {user?.role?.toLowerCase() ===
              "advising_student" && (
              <DropdownMenuItem
                onClick={() => navigate("/student/wallet")}
                className="flex cursor-pointer items-center gap-4 rounded-xl px-3 py-3 text-slate-700"
              >
                <WalletCards className="size-5 shrink-0 text-slate-500" />

                <span className="flex-1">
                  <span className="block font-semibold">
                    Wallet &amp; Payments
                  </span>

                  <span className="block text-xs font-normal text-slate-500">
                    Balance, activity &amp; documents
                  </span>
                </span>

                <ChevronRight className="size-4 text-slate-400" />
              </DropdownMenuItem>
            )}

            <div className="my-3 border-t border-slate-200" />

            <DropdownMenuItem onClick={toggleNotificationSound}>{notificationMuted ? "Enable notification sound" : "Mute notification sound"}</DropdownMenuItem>
            <DropdownMenuItem onClick={() => setMotionPaused(!motionPaused)}>
              {motionPaused ? "Enable decorative motion" : "Reduce decorative motion"}
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => setMochiMuted(!mochiMuted)}>
              {mochiMuted ? "Let Mochi chat" : "Mute Mochi's chatter"}
            </DropdownMenuItem>
            {/* Sign out */}
            <DropdownMenuItem
              onClick={openLogoutDialog}
              className="flex cursor-pointer items-center gap-4 rounded-xl px-3 py-3 font-semibold text-amber-900"
            >
              <LogOut className="size-5" />
              <span>Sign out</span>
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>

        {/* Logout confirmation dialog */}
        <AlertDialog
          open={logoutOpen}
          onOpenChange={handleLogoutDialogChange}
        >
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>
                Log out?
              </AlertDialogTitle>

              <AlertDialogDescription>
                Are you sure you want to log out of
                your account?
              </AlertDialogDescription>
            </AlertDialogHeader>

            {logoutError && (
              <p
                role="alert"
                className="text-sm text-destructive"
              >
                {logoutError}
              </p>
            )}

            <AlertDialogFooter>
              <AlertDialogCancel
                disabled={loggingOut}
              >
                Cancel
              </AlertDialogCancel>

              <AlertDialogAction
                type="button"
                disabled={loggingOut}
                onClick={handleLogout}
              >
                {loggingOut
                  ? "Logging out..."
                  : "Logout"}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </div>
    </header>
  );
}
