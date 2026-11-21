import { useRef, useState } from "react";
import { logoutFeedback } from "../../lib/logoutFlow.js";
import {
    AlertDialog,
    AlertDialogAction,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
    AlertDialogTrigger,
} from '@/components/ui/alert-dialog';

import { LogOut } from 'lucide-react';

import { Button } from '@/components/ui/button';

export default function LogoutConfirmationDialog({
  onLogout,
  iconOnly = false,
}) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const pending = useRef(false);
  async function confirm() {
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    setError("");
    try { await onLogout(); setOpen(false); }
    catch (failure) { setError(logoutFeedback(failure)); }
    finally { pending.current = false; setBusy(false); }
  }
  return (
    <AlertDialog open={open} onOpenChange={next => {
      if (!pending.current) { setOpen(next); setError(""); }
    }}>
      <AlertDialogTrigger
        render={
          <Button
            type="button"
            variant="outline"
            size={iconOnly ? "icon" : "sm"}
            className={iconOnly ? "" : "w-full justify-start gap-2"}
            aria-label="Logout"
          >
            <LogOut className="h-4 w-4" />
            {!iconOnly && <span>Logout</span>}
          </Button>
        }
      />

      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Log out?</AlertDialogTitle>
          <AlertDialogDescription>
            Are you sure you want to log out of your account?
          </AlertDialogDescription>
        </AlertDialogHeader>

        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        <AlertDialogFooter>
          <AlertDialogCancel disabled={busy}>Cancel</AlertDialogCancel>
          <AlertDialogAction type="button" disabled={busy} onClick={confirm}>
            {busy ? "Logging out..." : "Logout"}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}