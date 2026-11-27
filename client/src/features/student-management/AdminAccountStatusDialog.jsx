import { useRef, useState } from "react";
import { toast } from "sonner";
import { getStudent } from "../../api/students.js";
import { updateUserAccountStatus } from "../../api/users.js";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";

export default function AdminAccountStatusDialog({ student, onClose, onRefresh }) {
  const [pending, setPending] = useState(false);
  const busy = useRef(false);
  const active = String(student.accountStatus).toLowerCase() === "active";
  const nextStatus = active ? "inactive" : "active";
  const action = active ? "Deactivate" : "Activate";

  async function confirm() {
    if (busy.current) return;
    busy.current = true;
    setPending(true);
    try {
      // The directory exposes a student ID, not a user ID. Resolve the account
      // through the existing authorized details endpoint before updating it.
      const { data } = await getStudent(student.id);
      if (!data?.userId) throw new Error("Student account could not be found.");
      if (String(data.accountStatus).toLowerCase() !== String(student.accountStatus).toLowerCase()) {
        toast.error("Account status has changed. Please check the current status and try again.");
        onRefresh();
        onClose();
        return;
      }
      await updateUserAccountStatus(data.userId, nextStatus);
      toast.success(active ? "Account deactivated successfully." : "Account activated successfully.");
      onRefresh();
      onClose();
    } catch (error) {
      toast.error(error?.response?.data?.error?.message ?? error?.message ?? "Unable to update account status.");
    } finally {
      busy.current = false;
      setPending(false);
    }
  }

  return (
    <AlertDialog open onOpenChange={(open) => { if (!open && !busy.current) onClose(); }}>
      <AlertDialogContent className="admin-confirm-dialog">
        <AlertDialogHeader>
          <AlertDialogTitle>{action} account?</AlertDialogTitle>
          <AlertDialogDescription>
            {active
              ? `${student.fullName || student.studentNumber} will no longer be able to sign in. Academic and scheduling records will be preserved.`
              : `${student.fullName || student.studentNumber} will regain access to their account.`}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={pending}>Cancel</AlertDialogCancel>
          <AlertDialogAction type="button" variant={active ? "destructive" : "default"}
            disabled={pending} onClick={confirm}>
            {pending ? (active ? "Deactivating…" : "Activating…") : action}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
