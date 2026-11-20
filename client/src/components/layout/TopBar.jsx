
import { useEffect, useState } from "react";
import { Bell, ChevronDown, ChevronRight, LogOut, WalletCards, UserRound } from "lucide-react";
import { useNavigate } from "react-router-dom";

import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuItem } from "@/components/ui/dropdown-menu";
import { AlertDialog, AlertDialogContent, AlertDialogHeader, AlertDialogTitle, AlertDialogDescription, AlertDialogFooter, AlertDialogCancel, AlertDialogAction } from "@/components/ui/alert-dialog";
import { getUnreadNotificationCount } from "@/api/notifications";

export default function TopBar({ user, onLogout }) {
  const navigate = useNavigate();

  const [hasUnread, setHasUnread] = useState(false);
  const [logoutOpen, setLogoutOpen] = useState(false);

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

        {/* Shared accessible account menu. Only Advising Students get Wallet. */}
        <DropdownMenu>
          <DropdownMenuTrigger className="guc-shell-profile" aria-label="Account menu">
            <span className="guc-shell-avatar">{(user?.fullName?.trim()?.[0] ?? 'U').toUpperCase()}</span>
            <span className="guc-shell-profile-label"><strong>{user?.fullName ?? 'User'}</strong><small>{role}</small></span>
            <ChevronDown size={15} aria-hidden="true" />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="wallet-account-menu w-[min(430px,calc(100vw-24px))] rounded-[20px] border border-slate-200 bg-white p-4 shadow-xl">
            <div className="flex items-center gap-4 border-b border-slate-200 px-3 py-3 pb-5">
              <span className="flex size-14 shrink-0 items-center justify-center rounded-full bg-orange-50 text-xl font-bold text-amber-700">{(user?.fullName?.trim()?.[0] ?? 'U').toUpperCase()}</span>
              <div className="min-w-0"><p className="truncate font-bold text-slate-800">{user?.fullName ?? 'User'}</p><p className="text-sm text-slate-500">{role} · GUC</p></div>
            </div>
            <div className="px-2 pb-2 pt-4 text-[11px] font-bold uppercase tracking-[.14em] text-slate-400">My account</div>
            <DropdownMenuItem onClick={() => navigate('/profile')} className="flex cursor-pointer items-center gap-4 rounded-xl px-3 py-3 text-slate-700">
              <UserRound className="size-5 shrink-0 text-slate-500" />
              <span className="flex-1"><span className="block font-semibold">My profile</span><span className="block text-xs font-normal text-slate-500">Personal and academic details</span></span>
              <ChevronRight className="size-4 text-slate-400" />
            </DropdownMenuItem>
            {user?.role?.toLowerCase() === 'advising_student' && (
              <DropdownMenuItem onClick={() => navigate('/student/wallet')} className="flex cursor-pointer items-center gap-4 rounded-xl px-3 py-3 text-slate-700">
                <WalletCards className="size-5 shrink-0 text-slate-500" />
                <span className="flex-1"><span className="block font-semibold">Wallet &amp; Payments</span><span className="block text-xs font-normal text-slate-500">Balance, activity &amp; documents</span></span>
                <ChevronRight className="size-4 text-slate-400" />
              </DropdownMenuItem>
            )}
            <div className="my-3 border-t border-slate-200" />
            <DropdownMenuItem onClick={() => setLogoutOpen(true)} className="flex cursor-pointer items-center gap-4 rounded-xl px-3 py-3 font-semibold text-amber-900">
              <LogOut className="size-5" /><span>Sign out</span>
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
        <AlertDialog open={logoutOpen} onOpenChange={setLogoutOpen}>
          <AlertDialogContent>
            <AlertDialogHeader><AlertDialogTitle>Log out?</AlertDialogTitle><AlertDialogDescription>Are you sure you want to log out of your account?</AlertDialogDescription></AlertDialogHeader>
            <AlertDialogFooter><AlertDialogCancel>Cancel</AlertDialogCancel><AlertDialogAction onClick={onLogout}>Logout</AlertDialogAction></AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </div>
    </header>
  );
}
