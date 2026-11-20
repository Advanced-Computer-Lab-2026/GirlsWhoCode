
import { useId, useRef, useState, useEffect } from 'react';
import { Button } from '../../components/ui/button.jsx';
import { weekdayLabel } from '../../lib/weekdays.js';
import { Check, X, AlertTriangle } from 'lucide-react';
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogCancel,
  AlertDialogAction,
} from '../../components/ui/alert-dialog.jsx';
import {
  useStaffSlotChangeDecision,
} from './useStaffSlotChangeDecision.js';

export function StaffSlotChangeDecisionForm({
  request,
  comparison,
  selectedSlotId: controlledSlotId,
  onSelectSlotId,
  onDecided,
  onPendingChange,
  onReloadRequest,
}) {
  const fieldId = useId();
  const decisionLock = useRef(false);
  const confirmationContainer = useRef(null);

  // Decision toggle: 'APPROVED' or 'REJECTED'
  const [decision, setDecision] = useState('APPROVED');
  const [internalSlotId, setInternalSlotId] = useState('');
  const [confirmationOpen, setConfirmationOpen] = useState(false);

  const replacementSlotId =
    controlledSlotId !== undefined ? controlledSlotId : internalSlotId;

  function setReplacementSlotId(id) {
    if (onSelectSlotId) {
      onSelectSlotId(id);
    } else {
      setInternalSlotId(id);
    }
  }

  const [responseNote, setResponseNote] = useState('');
  const [selectionError, setSelectionError] = useState('');

  const {
    pending,
    error,
    submit,
  } = useStaffSlotChangeDecision(request.id);

  const groups = comparison?.alternatives ?? [];
  const availableGroups = groups.filter((group) => group.isAvailable);

  // Auto-select first available slot if none selected, or first alternative slot
  useEffect(() => {
    if (decision === 'APPROVED' && !replacementSlotId && groups.length > 0) {
      const preferredSlot =
        availableGroups[0]?.slots[0]?.slotId || groups[0]?.slots[0]?.slotId;

      if (preferredSlot) {
        setReplacementSlotId(preferredSlot);
      }
    }
  }, [decision, availableGroups, groups, replacementSlotId]);

  const selectedGroup = groups.find(
    (group) => group.slotIds?.includes(replacementSlotId),
  );

  const selectedSlot = selectedGroup?.slots?.find(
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

  function handleDecisionSubmit(e) {
    e?.preventDefault();

    if (decisionLock.current || pending || !currentRequest) return;

    setSelectionError('');

    if (decision === 'APPROVED' && !canApprove) {
      setSelectionError(
        selectedGroup && !selectedGroup.isAvailable
          ? `Group ${selectedGroup.groupNumber} cannot be assigned due to timetable clashes or capacity limits.`
          : 'Please select an available, clash-free replacement meeting.',
      );
      return;
    }

    setConfirmationOpen(true);
  }

  async function confirmDecision() {
    if (decisionLock.current || pending || !currentRequest) return;

    setSelectionError('');

    if (decision === 'APPROVED' && !canApprove) {
      setConfirmationOpen(false);
      setSelectionError(
        selectedGroup && !selectedGroup.isAvailable
          ? `Group ${selectedGroup.groupNumber} cannot be assigned due to timetable clashes or capacity limits.`
          : 'Please select an available, clash-free replacement meeting.',
      );
      return;
    }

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
    onPendingChange?.(true);

    try {
      const result = await submit(input);

      setConfirmationOpen(false);
      if (result) {
        onDecided?.(result);
      }
    } finally {
      decisionLock.current = false;
      onPendingChange?.(false);
    }
  }

  return (
    <>
      <section
        ref={confirmationContainer}
        aria-label="Decide slot-change request"
        aria-busy={pending}
        className="space-y-4 pt-3"
      >
        {/* ── SMOOTH DECISION TOGGLE (APPROVE VS REJECT) ── */}
        <div className="flex items-center gap-2 border-b border-slate-100 dark:border-border pb-3">
          <button
            type="button"
            onClick={() => {
              setDecision('APPROVED');
              setSelectionError('');
            }}
            disabled={pending}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer ${
              decision === 'APPROVED'
                ? 'bg-emerald-600 text-white shadow-xs'
                : 'bg-slate-100 dark:bg-muted text-slate-600 dark:text-muted-foreground hover:bg-slate-200 dark:hover:bg-muted/80'
            }`}
          >
            <Check className="size-3.5" />
            Approve Request
          </button>

          <button
            type="button"
            onClick={() => {
              setDecision('REJECTED');
              setSelectionError('');
            }}
            disabled={pending}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer ${
              decision === 'REJECTED'
                ? 'bg-red-600 text-white shadow-xs'
                : 'bg-slate-100 dark:bg-muted text-slate-600 dark:text-muted-foreground hover:bg-slate-200 dark:hover:bg-muted/80'
            }`}
          >
            <X className="size-3.5" />
            Reject Request
          </button>
        </div>

        {/* ── APPROVAL VIEW ── */}
        {decision === 'APPROVED' && (
          <div className="space-y-3">
            {groups.length === 0 ? (
              <p className="text-xs text-slate-500 italic p-3 bg-slate-50 dark:bg-muted/30 rounded-lg">
                No alternative groups exist for this course component.
              </p>
            ) : (
              <div className="space-y-1.5">
                <label
                  htmlFor={`${fieldId}-slot`}
                  className="text-xs font-bold text-slate-700 dark:text-slate-300 block"
                >
                  Exact Placement Meeting (Approval Target)
                </label>

                <select
                  id={`${fieldId}-slot`}
                  value={replacementSlotId}
                  disabled={pending || !comparison || !currentRequest}
                  onChange={(event) => {
                    setReplacementSlotId(event.target.value);
                    setSelectionError('');
                  }}
                  className="h-9 w-full rounded-lg border border-slate-200 dark:border-border bg-white dark:bg-background px-3 text-xs text-slate-900 dark:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary shadow-2xs"
                >
                  <option value="">
                    Select an available replacement meeting
                  </option>

                  {groups.map((group) => (
                    <optgroup
                      key={group.groupNumber}
                      label={`Group ${group.groupNumber} — ${
                        group.isAvailable
                          ? `${group.remainingCapacity} seats left`
                          : group.hasClash
                          ? 'Timetable Clash'
                          : group.isFull
                          ? 'Full (0 seats)'
                          : 'Unavailable'
                      }`}
                    >
                      {group.slots.map((slot) => (
                        <option
                          key={slot.slotId}
                          value={slot.slotId}
                        >
                          Group {group.groupNumber} · {weekdayLabel(slot.day)} {slot.startTime}–{slot.endTime} · Room {slot.room}
                          {!group.isAvailable
                            ? group.hasClash
                              ? ' · (Timetable Clash)'
                              : ' · (Unavailable)'
                            : ` · (${group.remainingCapacity} seats left)`}
                        </option>
                      ))}
                    </optgroup>
                  ))}
                </select>

                {/* Status note if selected group has timetable clashes or no seats */}
                {selectedGroup && !selectedGroup.isAvailable && (
                  <div className="p-2.5 rounded-lg bg-amber-50 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-900 text-[11px] text-amber-800 dark:text-amber-300 space-y-1">
                    <div className="flex items-center gap-1.5 font-bold">
                      <AlertTriangle className="size-3.5 text-amber-600 shrink-0" />
                      <span>
                        Group {selectedGroup.groupNumber} Cannot Be Assigned
                      </span>
                    </div>
                    <p className="leading-relaxed">
                      {selectedGroup.hasClash
                        ? `This group conflicts with the student's schedule${
                            selectedGroup.clashes?.length
                              ? ` (${selectedGroup.clashes.map((c) => c.courseCode || 'another course').join(', ')})`
                              : ''
                          }. Select a clash-free group with open seats, or reject the request.`
                        : selectedGroup.isFull
                        ? 'This group has reached maximum student capacity. Select an alternative group or reject the request.'
                        : 'This group is currently unavailable.'}
                    </p>
                  </div>
                )}

                {/* Selection summary confirmation when valid and clash-free */}
                {selectedSlot && selectedGroup && selectedGroup.isAvailable && (
                  <div className="flex items-center gap-2 p-2 rounded-lg bg-emerald-50/60 dark:bg-emerald-950/20 border border-emerald-200 dark:border-emerald-800 text-[11px] text-emerald-800 dark:text-emerald-300">
                    <span className="font-semibold">Target Assignment:</span>
                    <span>Group {selectedGroup.groupNumber}</span>
                    <span>·</span>
                    <span>
                      {weekdayLabel(selectedSlot.day)} {selectedSlot.startTime}–{selectedSlot.endTime}
                    </span>
                    <span>·</span>
                    <span>Room {selectedSlot.room}</span>
                    <span>({selectedGroup.remainingCapacity} seats available)</span>
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* ── REJECTION VIEW ── */}
        {decision === 'REJECTED' && (
          <div className="p-3 rounded-xl bg-red-50/50 dark:bg-red-950/20 border border-red-200 dark:border-red-900 text-xs text-red-800 dark:text-red-300">
            <p className="font-medium">
              The request will be rejected. The student will remain assigned
              to their current slot without modification.
            </p>
          </div>
        )}

        {/* ── OPTIONAL RESPONSE NOTE ── */}
        <div className="space-y-1">
          <label
            htmlFor={`${fieldId}-note`}
            className="text-xs font-medium text-slate-600 dark:text-muted-foreground block"
          >
            Response note (optional)
          </label>

          <textarea
            id={`${fieldId}-note`}
            value={responseNote}
            disabled={pending}
            maxLength={2000}
            rows={2}
            placeholder={
              decision === 'APPROVED'
                ? 'Add an optional approval message for student records…'
                : 'Add an optional reason for the rejection (e.g. all alternate groups clash with timetable)…'
            }
            onChange={(event) => setResponseNote(event.target.value)}
            className="w-full rounded-lg border border-slate-200 dark:border-border bg-white dark:bg-background px-3 py-2 text-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary shadow-2xs resize-none"
          />
        </div>

        {!currentRequest && (
          <p
            role="status"
            className="text-xs text-amber-600 dark:text-amber-400 font-medium"
          >
            The request or schedule record has changed. Please reload before deciding.
          </p>
        )}

        {selectionError && (
          <p role="alert" className="text-xs text-destructive font-medium">
            {selectionError}
          </p>
        )}

        {error && (
          <div className="space-y-2 p-3 rounded-lg bg-red-50 text-xs text-red-700">
            <p role="alert">{error}</p>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={onReloadRequest}
              disabled={pending}
            >
              Reload Request Details
            </Button>
          </div>
        )}

        {/* ── ACTION BUTTONS ── */}
        <div className="pt-2 flex items-center justify-end gap-2.5">
          {decision === 'APPROVED' ? (
            <Button
              type="button"
              disabled={pending || !canApprove}
              onClick={handleDecisionSubmit}
              className="bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-xs px-4"
            >
              {pending ? 'Saving Approval…' : 'Confirm Approval'}
            </Button>
          ) : (
            <Button
              type="button"
              variant="destructive"
              disabled={pending || !currentRequest}
              onClick={handleDecisionSubmit}
              className="font-semibold text-xs px-4"
            >
              {pending ? 'Saving Rejection…' : 'Confirm Rejection'}
            </Button>
          )}
        </div>
      </section>

      {/* ── EXISTING SHADCN CONFIRMATION COMPONENT ── */}
      <AlertDialog
        open={confirmationOpen}
        onOpenChange={(open) => {
          if (!pending && !decisionLock.current) {
            setConfirmationOpen(open);
          }
        }}
      >
        <AlertDialogContent portalContainer={confirmationContainer}>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {decision === 'APPROVED'
                ? 'Approve Slot Change?'
                : 'Reject Slot Change?'}
            </AlertDialogTitle>

            <AlertDialogDescription>
              {decision === 'APPROVED'
                ? 'Confirm the replacement group and meeting details below.'
                : 'The student will remain assigned to their current slot.'}
            </AlertDialogDescription>
          </AlertDialogHeader>

          {decision === 'APPROVED' && selectedGroup && selectedSlot && (
            <div className="space-y-2 rounded-lg border border-border bg-muted/40 p-4 text-sm">
              <p>
                <strong>Replacement group:</strong>{' '}
                {selectedGroup.groupNumber}
              </p>

              <p>
                <strong>Meeting:</strong>{' '}
                {weekdayLabel(selectedSlot.day)},{' '}
                {selectedSlot.startTime}–{selectedSlot.endTime}
              </p>

              <p>
                <strong>Room:</strong> {selectedSlot.room}
              </p>

              <p className="text-muted-foreground">
                All meetings of this group will be assigned together.
              </p>
            </div>
          )}

          <AlertDialogFooter>
            <AlertDialogCancel disabled={pending}>
              Cancel
            </AlertDialogCancel>

            <AlertDialogAction
              disabled={
                pending ||
                !currentRequest ||
                (decision === 'APPROVED' && !canApprove)
              }
              onClick={(event) => {
                event.preventDefault();
                void confirmDecision();
              }}
              className={
                decision === 'APPROVED'
                  ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                  : 'bg-destructive text-white hover:bg-destructive/90'
              }
            >
              {pending
                ? 'Saving…'
                : decision === 'APPROVED'
                  ? 'Yes, Approve'
                  : 'Yes, Reject'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
