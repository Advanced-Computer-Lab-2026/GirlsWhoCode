
import { Button } from '../../components/ui/button.jsx';
import { Badge } from '../../components/ui/badge.jsx';
import { useEffect, useRef, useState } from 'react';
import {
  useStaffSlotChangeRequest,
} from './useStaffSlotChangeRequest.js';
import {
  StaffSlotChangeComparison,
} from './StaffSlotChangeComparison.jsx';

const labels = {
  LECTURE: 'Lecture',
  TUTORIAL: 'Tutorial',
  LAB: 'Lab',
  PENDING: 'Pending',
  APPROVED: 'Approved',
  REJECTED: 'Rejected',
  WITHDRAWN: 'Withdrawn',
};

const days = [
  '',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
  'Sunday',
];

const dateFormatter = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Africa/Cairo',
  dateStyle: 'medium',
  timeStyle: 'short',
});

function formatDate(value) {
  if (!value) return 'Not recorded';

  const date = new Date(value);

  return Number.isNaN(date.getTime())
    ? 'Unavailable'
    : dateFormatter.format(date);
}

function DetailField({ label, children }) {
  return (
    <div className="space-y-1">
      <dt className="text-sm text-muted-foreground">
        {label}
      </dt>

      <dd className="whitespace-pre-wrap break-words text-sm font-medium">
        {children}
      </dd>
    </div>
  );
}

function SlotSummary({ title, slot }) {
  return (
    <section className="space-y-3 rounded-lg border border-border p-4">
      <h3 className="font-semibold">{title}</h3>

      {!slot ? (
        <p className="text-sm text-muted-foreground">
          No slot recorded.
        </p>
      ) : !slot.available ? (
        <p className="text-sm text-muted-foreground">
          Slot information is no longer available.
        </p>
      ) : (
        <dl className="grid gap-3 sm:grid-cols-2">
          <DetailField label="Component">
            {labels[slot.type] ?? slot.type ?? 'Unavailable'}
          </DetailField>

          <DetailField label="Group">
            {slot.groupNumber ?? 'Unavailable'}
          </DetailField>

          <DetailField label="Day">
            {days[slot.day] || 'Unavailable'}
          </DetailField>

          <DetailField label="Time">
            {slot.startTime ?? '?'} – {slot.endTime ?? '?'}
          </DetailField>

          <DetailField label="Room">
            {slot.room ?? 'Unavailable'}
          </DetailField>
        </dl>
      )}
    </section>
  );
}

export function StaffSlotChangeRequestDetails({
  requestId,
  onClose,
  onChanged,
}) {
  const dialogRef = useRef(null);
    const [decisionPending, setDecisionPending] = useState(false);
  const [successMessage, setSuccessMessage] = useState('');
  const {
    status,
    data,
    error,
    retry,
  } = useStaffSlotChangeRequest(requestId);

    function handleDecided(result) {
    setSuccessMessage(
      `Request ${result.status === 'APPROVED' ? 'approved' : 'rejected'}. The schedule remains Ready for Student Review.`,
    );

    retry();
    onChanged?.();
  }
  // Open a native modal and restore focus when it closes.
  useEffect(() => {
    const dialog = dialogRef.current;
    const previousFocus = document.activeElement;

    dialog.showModal();

    return () => {
      dialog.close();

      if (
        previousFocus instanceof HTMLElement &&
        previousFocus.isConnected
      ) {
        previousFocus.focus();
      }
    };
  }, []);

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="slot-change-details-title"
      aria-describedby="slot-change-details-description"
      onCancel={(event) => {
        event.preventDefault();

        if (!decisionPending) {
          onClose();
        }
      }}
      className="m-auto max-h-[85vh] w-[92vw] max-w-3xl overflow-y-auto rounded-xl border border-border bg-background p-0 text-foreground shadow-xl backdrop:bg-black/50"
    >
      <div className="flex items-start justify-between gap-4 border-b border-border p-5">
        <div>
          <h2
            id="slot-change-details-title"
            className="text-xl font-semibold"
          >
            Slot-change request details
          </h2>

          <p
            id="slot-change-details-description"
            className="mt-1 text-sm text-muted-foreground"
          >
            Review the selected request.
            Dates and times are shown in Cairo time.
          </p>
        </div>

        <Button
          type="button"
          variant="outline"
          onClick={onClose}
          disabled={decisionPending}
        >
          Close
        </Button>
      </div>
      
              {successMessage && (
          <p
            role="status"
            className="rounded-md border border-border p-3 text-sm"
          >
            {successMessage}
          </p>
        )}
      <div
        className="space-y-5 p-5"
        aria-busy={status === 'loading'}
      >
        {status === 'loading' && (
          <p role="status" className="text-sm text-muted-foreground">
            Loading request details…
          </p>
        )}

        {status === 'error' && (
          <div className="space-y-3">
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>

            <Button
              type="button"
              variant="outline"
              onClick={retry}
            >
              Try again
            </Button>
          </div>
        )}

        {status === 'success' && data && (
          <>
            <dl className="grid gap-4 sm:grid-cols-2">
              <DetailField label="Student">
                {data.studentName ?? 'Unavailable'}
              </DetailField>

              <DetailField label="Student ID">
                {data.studentNumber}
              </DetailField>

              <DetailField label="Advisor">
                {data.advisorName ?? 'Unassigned'}
              </DetailField>

              <DetailField label="Course">
                {data.courseCode ?? 'Unavailable'}
                {' · '}
                {data.courseName ?? 'Unavailable'}
              </DetailField>

              <DetailField label="Requested component">
                {labels[data.componentType] ?? data.componentType}
              </DetailField>

              <DetailField label="Status">
                <Badge variant="outline">
                  {labels[data.status] ?? data.status}
                </Badge>
              </DetailField>

              <DetailField label="Submitted">
                {formatDate(data.submittedAt)}
              </DetailField>

              {data.withdrawnAt && (
                <DetailField label="Withdrawn">
                  {formatDate(data.withdrawnAt)}
                </DetailField>
              )}
            </dl>

            <section className="space-y-2 rounded-lg border border-border p-4">
              <h3 className="font-semibold">
                Student preference note
              </h3>

              <p className="whitespace-pre-wrap break-words text-sm">
                {data.preferenceNote || 'No preference note provided.'}
              </p>
            </section>

            <SlotSummary
              title="Original slot referenced by the request"
              slot={data.currentSlot}
            />
            <StaffSlotChangeComparison
              requestId={requestId}
              request={data}
              onDecided={handleDecided}
              onPendingChange={setDecisionPending}
              onReloadRequest={retry}
              decisionPending={decisionPending}
            />

            {data.replacementSlot && (
              <SlotSummary
                title="Recorded replacement slot"
                slot={data.replacementSlot}
              />
            )}

            <section className="space-y-3 rounded-lg border border-border p-4">
              <h3 className="font-semibold">
                Recorded response
              </h3>

              <dl className="grid gap-4 sm:grid-cols-2">
                <DetailField label="Responded by">
                  {data.responderName ?? 'Not recorded'}
                </DetailField>

                <DetailField label="Responded at">
                  {formatDate(data.respondedAt)}
                </DetailField>

                <DetailField label="Response note">
                  {data.responseNote || 'No response note recorded.'}
                </DetailField>
              </dl>
            </section>
          </>
        )}
      </div>
    </dialog>
  );
}