
import { useState } from 'react';
import { ScheduleCalendar } from './ScheduleCalendar.jsx';
import { removeDraftSlotGroup } from '@/api/sprint2Scheduling';

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';

export function EditableScheduleCalendar({
  schedule,
  studentId,
  termId,
  actor,
  onRemoved,
}) {
  const [selected, setSelected] = useState(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');

  const canEdit =
    schedule?.state === 'DRAFT' &&
    ['advisor', 'coordinator'].includes(actor);

  async function confirmRemoval(event) {
    event.preventDefault();

    if (!selected || pending) return;

    setPending(true);
    setError('');

    try {
      const rawUpdatedAt = schedule?.updatedAt;

      if (!rawUpdatedAt || Number.isNaN(Date.parse(rawUpdatedAt))) {
        throw new Error(
          'The schedule timestamp is unavailable. Refresh the schedule and try again.'
        );
      }

      const expectedUpdatedAt = new Date(rawUpdatedAt).toISOString();

      await removeDraftSlotGroup(
        studentId,
        termId,
        selected.course.courseOfferingId,
        {
          componentType: selected.type,
          expectedUpdatedAt,
        }
      );

      const successMessage =
        `${selected.course.courseCode} ${selected.type} ` +
        `Group ${selected.groupNumber} removed successfully.`;

      setSelected(null);
      onRemoved?.(successMessage);
    } catch (err) {
      setError(
        err?.response?.data?.error?.message ??
        err?.response?.data?.message ??
        err?.message ??
        'Unable to remove this slot. Refresh the schedule and try again.'
      );
    } finally {
      setPending(false);
    }
  }

  return (
    <>
      <ScheduleCalendar
        schedule={schedule}
        removalPending={pending}
        onRemoveSlot={
          canEdit
            ? (item) => {
                setError('');
                setSelected(item);
              }
            : undefined
        }
      />

      <AlertDialog
        open={Boolean(selected)}
        onOpenChange={(open) => {
          if (!open && !pending) {
            setSelected(null);
            setError('');
          }
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              Remove assigned slot?
            </AlertDialogTitle>

            <AlertDialogDescription>
              Remove {selected?.course.courseCode}{' '}
              {selected?.type?.toLowerCase()} Group{' '}
              {selected?.groupNumber}?

              <span className="mt-2 block">
                All meetings in this group will be unassigned
                and its reserved seats released. The course
                and its other components will remain in the draft.
              </span>
            </AlertDialogDescription>
          </AlertDialogHeader>

          {error && (
            <p
              role="alert"
              className="text-sm text-destructive"
            >
              {error}
            </p>
          )}

          <AlertDialogFooter>
            <AlertDialogCancel disabled={pending}>
              Cancel
            </AlertDialogCancel>

            <AlertDialogAction
              disabled={pending}
              onClick={confirmRemoval}
            >
              {pending ? 'Removing…' : 'Remove slot'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
