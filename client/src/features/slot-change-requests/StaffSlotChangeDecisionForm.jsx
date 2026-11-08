import { useId, useRef, useState } from 'react';

import { Button } from '../../components/ui/button.jsx';
import { weekdayLabel } from '../../lib/weekdays.js';

import {
  useStaffSlotChangeDecision,
} from './useStaffSlotChangeDecision.js';

export function StaffSlotChangeDecisionForm({
  request,
  comparison,
  onDecided,
  onPendingChange,
  onReloadRequest,
}) {
  const fieldId = useId();
  const decisionLock = useRef(false);

  const [replacementSlotId, setReplacementSlotId] = useState('');
  const [responseNote, setResponseNote] = useState('');
  const [selectionError, setSelectionError] = useState('');

  const {
    pending,
    error,
    submit,
  } = useStaffSlotChangeDecision(request.id);

  const groups = comparison?.alternatives ?? [];

  const selectedGroup = groups.find(
    (group) => group.slotIds.includes(replacementSlotId),
  );

  const selectedSlot = selectedGroup?.slots.find(
    (slot) => slot.slotId === replacementSlotId,
  );

  const currentRequest =
    request.status === 'PENDING' &&
    Boolean(request.updatedAt) &&
    (
      !comparison ||
      (
        comparison.requestStatus === 'PENDING' &&
        comparison.scheduleState === 'READY_FOR_STUDENT_REVIEW'
      )
    );

  const canApprove =
    currentRequest &&
    comparison?.requestSlotStillAssigned &&
    comparison.isPublished &&
    Boolean(comparison.scheduleUpdatedAt) &&
    selectedGroup?.isAvailable;

  async function handleDecision(decision) {
    if (decisionLock.current || pending || !currentRequest) return;

    setSelectionError('');

    if (decision === 'APPROVED' && !canApprove) {
      setSelectionError(
        'Select an available replacement meeting from the current comparison.',
      );
      return;
    }

    const description = decision === 'APPROVED'
      ? `Approve this request and move the student to group ${selectedGroup.groupNumber}?\nSelected meeting: ${weekdayLabel(selectedSlot.day)}, ${selectedSlot.startTime}–${selectedSlot.endTime}, room ${selectedSlot.room}.\nAll meetings of this group will be assigned together.`
      : 'Reject this slot-change request? The student’s assigned slots will stay the same.';

    if (!window.confirm(description)) return;

    const input = {
      decision,
      expectedUpdatedAt: request.updatedAt,
      responseNote: responseNote.trim(),

      ...(decision === 'APPROVED'
        ? {
            replacementSlotId,
            expectedScheduleUpdatedAt: comparison.scheduleUpdatedAt,
          }
        : {}),
    };

    decisionLock.current = true;
    onPendingChange(true);

    try {
      const result = await submit(input);

      if (result) {
        onDecided(result);
      }
    } finally {
      decisionLock.current = false;
      onPendingChange(false);
    }
  }

  return (
    <section
      aria-label="Decide slot-change request"
      aria-busy={pending}
      className="space-y-4 border-t border-border pt-4"
    >
      <h4 className="font-semibold">
        Approve or reject request
      </h4>

      <div className="space-y-2">
        <label
          htmlFor={`${fieldId}-slot`}
          className="text-sm font-medium"
        >
          Exact replacement meeting (approval only)
        </label>

        <select
          id={`${fieldId}-slot`}
          value={replacementSlotId}
          disabled={pending || !comparison || !currentRequest}
          onChange={(event) => {
            setReplacementSlotId(event.target.value);
            setSelectionError('');
          }}
          className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <option value="">
            Select an available meeting
          </option>

          {groups.flatMap((group) =>
            group.slots.map((slot) => (
              <option
                key={slot.slotId}
                value={slot.slotId}
                disabled={!group.isAvailable}
              >
                Group {group.groupNumber}
                {' · '}
                {weekdayLabel(slot.day)}
                {' '}
                {slot.startTime}–{slot.endTime}
                {' · '}
                {slot.room}
                {!group.isAvailable ? ' · Unavailable' : ''}
              </option>
            )),
          )}
        </select>

        <p className="text-sm text-muted-foreground">
          The chosen meeting is recorded on the request.
          Every meeting in its group moves together.
        </p>
      </div>

      <div className="space-y-2">
        <label
          htmlFor={`${fieldId}-note`}
          className="text-sm font-medium"
        >
          Response note (optional)
        </label>

        <textarea
          id={`${fieldId}-note`}
          value={responseNote}
          disabled={pending}
          maxLength={2000}
          rows={3}
          onChange={(event) => setResponseNote(event.target.value)}
          className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        />
      </div>

      {!currentRequest && (
        <p role="status" className="text-sm text-muted-foreground">
          The request or schedule has changed.
          Reload the request details before deciding.
        </p>
      )}

      {selectionError && (
        <p role="alert" className="text-sm text-destructive">
          {selectionError}
        </p>
      )}

      {error && (
        <div className="space-y-2">
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>

          <Button
            type="button"
            variant="outline"
            onClick={onReloadRequest}
            disabled={pending}
          >
            Reload request details
          </Button>
        </div>
      )}

      {pending && (
        <p role="status" className="text-sm text-muted-foreground">
          Saving decision…
        </p>
      )}

      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          disabled={pending || !canApprove}
          onClick={() => handleDecision('APPROVED')}
        >
          Approve selected group
        </Button>

        <Button
          type="button"
          variant="outline"
          disabled={pending || !currentRequest}
          onClick={() => handleDecision('REJECTED')}
        >
          Reject request
        </Button>
      </div>
    </section>
  );
}