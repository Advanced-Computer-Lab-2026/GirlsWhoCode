import { useEffect, useRef, useState } from 'react';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { createOfferingDeletionRequest, deleteOfferingResource } from './offeringDeletion';

// Keep one deletion controller for the entire details view. Buttons and dialogs can
// live beside their relevant records without duplicating requests or confirmation logic.
export function OfferingDeleteActions({ offering, csrfToken, busy, onBusyChange, onDeleted, onUnauthorized, children }) {
  const [target, setTarget] = useState(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState(null);
  const request = useRef(null);
  if (request.current === null) request.current = createOfferingDeletionRequest();
  useEffect(() => () => request.current.cancel(), []);

  const selectedOffering = target?.offering ?? offering;
  const slot = target?.kind === 'slot'
    ? selectedOffering?.slots.find((item) => item._id === target.id)
    : undefined;
  const close = () => {
    if (pending || busy) return;
    setTarget(null);
    setError(null);
  };
  const selectTarget = (next) => {
    if (busy || pending) return;
    setError(null);
    setTarget(next);
  };

  async function confirm() {
    if (!target || !selectedOffering || busy || pending || (target.kind === 'slot' && !slot)) return;
    await request.current.run((signal) => deleteOfferingResource(
      selectedOffering,
      target.kind === 'slot' ? slot._id : undefined,
      { csrfToken, signal },
      (result) => {
        setTarget(null);
        setError(null);
        onDeleted(result, selectedOffering._id);
      },
    ), {
      start: () => { setPending(true); setError(null); onBusyChange(true); },
      failure: (failure) => {
        setError(failure);
        if (failure.status === 401) onUnauthorized?.(failure);
      },
      finish: () => { setPending(false); onBusyChange(false); },
    });
  }

  return <>
    {children({
      onDeleteOffering: (row) => selectTarget({ kind: 'offering', offering: row?._id ? row : offering }),
      onDeleteSlot: (slotId) => selectTarget({ kind: 'slot', id: slotId }),
      deleteDisabled: busy || pending || Boolean(target),
    })}
    <AlertDialog open={Boolean(target)} onOpenChange={(open) => { if (!open) close(); }}>
      <AlertDialogContent className="admin-confirm-dialog">
        <AlertDialogHeader>
          <AlertDialogTitle>{target?.kind === 'slot' ? 'Delete teaching slot?' : 'Delete course offering?'}</AlertDialogTitle>
          <AlertDialogDescription>
            {target?.kind === 'slot'
              ? `Delete ${slot?.type?.toLowerCase() ?? 'the selected'} group ${slot?.groupNumber ?? ''}? This cannot be undone.`
              : `Delete ${selectedOffering?.course?.courseCode ?? 'this course offering'} and all its teaching slots? This cannot be undone.`}
            {' '}Assigned students and protected references may prevent deletion. The final teaching slot cannot be deleted individually.
          </AlertDialogDescription>
        </AlertDialogHeader>
        {error && <p role="alert" className="text-sm text-destructive">
          {error.details?.[0]?.message ?? error.message ?? 'Deletion could not be completed.'}
        </p>}
        <AlertDialogFooter>
          <AlertDialogCancel type="button" disabled={pending || busy} onClick={close}>Cancel</AlertDialogCancel>
          <AlertDialogAction type="button" variant="destructive" disabled={pending || busy || (target?.kind === 'slot' && !slot)} onClick={confirm}>
            {pending ? 'Deleting…' : 'Delete'}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  </>;
}
