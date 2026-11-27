import { toast } from 'sonner';

import { useId, useRef, useState, useEffect } from 'react';
import { Button } from '../../components/ui/button.jsx';
import { weekdayLabel } from '../../lib/weekdays.js';
import { Check, X, AlertTriangle, Info, ArrowLeft } from 'lucide-react';

import {
  useStaffSlotChangeDecision,
} from './useStaffSlotChangeDecision.js';

export function StaffSlotChangeDecisionForm({
  request,
  decisionView,
  onDecisionViewChange,
  comparison,
  comparisonLoading = false,
  selectedSlotId: controlledSlotId,
  onSelectSlotId,
  onDecided,
  onPendingChange,
  onReloadRequest,
}) {
  const fieldId = useId();
  const decisionLock = useRef(false);

  // Decision toggle: 'APPROVED' or 'REJECTED'
  const decision = decisionView ?? 'APPROVED';
  const [internalSlotId, setInternalSlotId] = useState('');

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

  useEffect(() => {
    if (error) {
      toast.error(error);
    }
  }, [error]);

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

  async function handleDecisionSubmit(e) {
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
        aria-label="Decide slot-change request"
        aria-busy={pending}
        className="mai-slot-decision space-y-3"
      >
        {/* ── SMOOTH DECISION TOGGLE (APPROVE VS REJECT) ── */}
        {!decisionView ? (
        <div className="flex items-center gap-2 border-b border-slate-100 dark:border-border pb-3">
          <button
            type="button"
            onClick={() => {
              onDecisionViewChange('APPROVED');
              setSelectionError('');
            }}
            disabled={pending || !canApprove}
            className="mai-slot-decision-btn px-3.5 py-1.5 text-xs font-bold flex items-center gap-1.5"
          >
            <Check className="size-3.5" />
            Approve Request
          </button>

          <button
            type="button"
            onClick={() => {
              onDecisionViewChange('REJECTED');
              setSelectionError('');
            }}
            disabled={pending}
            className="mai-slot-decision-btn px-3.5 py-1.5 text-xs font-bold flex items-center gap-1.5"
          >
            <X className="size-3.5" />
            Reject Request
          </button>
        </div>

        ) : (
          <>
            <h3 className="text-sm font-semibold">
              {decision === 'APPROVED' ? 'Confirm approval' : 'Confirm rejection'}
            </h3>
        {/* ── APPROVAL VIEW ── */}
        {decision === 'APPROVED' && (
          <div className="space-y-3">
            {comparisonLoading ? null : !comparison ? (
              <p className="mai-slot-status">Replacement comparison is unavailable.</p>
            ) : groups.length === 0 ? (
              <p className="text-xs text-slate-500 italic p-3 bg-slate-50 dark:bg-muted/30 rounded-lg">
                No alternative groups exist for this course component.
              </p>
            ) : (
              <div className="space-y-1.5">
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
                  <div className="mai-slot-target">
                    <span className="mai-slot-kicker">Selected placement</span>
                    <div className="mai-slot-target-heading">
                      <span>Group {comparison?.currentGroup?.groupNumber ?? '—'}</span>
                      <span aria-hidden="true">→</span>
                      <strong>Group {selectedGroup.groupNumber}</strong>
                      <small>{selectedGroup.remainingCapacity} seats available</small>
                    </div>
                    <span>{weekdayLabel(selectedSlot.day)} · {selectedSlot.startTime}–{selectedSlot.endTime} · Room {selectedSlot.room}</span>
                    {selectedGroup.slots?.length > 1 && (
                      <span>All {selectedGroup.slots.length} meetings of this group will be assigned together.</span>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* ── REJECTION VIEW ── */}
        {decision === 'REJECTED' && (
          <div className="mai-slot-rejection">
            <Info size={18} aria-hidden="true" />
            <div>
            <strong>Current assignment will be retained</strong>
            <p>The student will remain in {comparison?.currentGroup?.groupNumber != null ? `Group ${comparison.currentGroup.groupNumber}` : 'their current group'}. Their schedule will not change.</p>
            </div>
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
        <div className="mai-slot-decision-footer">
         <button
  type="button"
  className="mai-slot-decision-btn px-3.5 py-1.5 text-xs font-bold flex items-center gap-1.5"
  disabled={pending}
  onClick={() => {
    setSelectionError('');
    onDecisionViewChange(null);
  }}
>
  <ArrowLeft className="size-3.5" />
  Back to comparison
</button>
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
          </>
        )}
      </section>

    </>
  );
}
