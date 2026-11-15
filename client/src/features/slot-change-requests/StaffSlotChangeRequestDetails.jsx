import { Button } from '../../components/ui/button.jsx';
import { Badge } from '../../components/ui/badge.jsx';
import { useEffect, useRef, useState } from 'react';
import {
  ArrowRightLeft,
  MessageSquareQuote,
  Clock,
  User,
  BookOpen,
  X,
  AlertCircle,
} from 'lucide-react';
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
  PENDING: 'Pending Review',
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
    <div className="space-y-0.5">
      <dt className="text-[11px] font-medium text-slate-500 dark:text-muted-foreground">
        {label}
      </dt>
      <dd className="whitespace-pre-wrap break-words text-xs font-semibold text-slate-900 dark:text-foreground">
        {children}
      </dd>
    </div>
  );
}

function SlotSummary({ title, slot }) {
  return (
    <section className="space-y-2.5 rounded-xl border border-slate-200 dark:border-border bg-slate-50/50 dark:bg-muted/20 p-3.5">
      <h3 className="font-bold text-xs text-slate-800 dark:text-foreground">
        {title}
      </h3>

      {!slot ? (
        <p className="text-xs text-slate-400">
          No slot recorded.
        </p>
      ) : !slot.available ? (
        <p className="text-xs text-slate-400">
          Slot information is no longer available.
        </p>
      ) : (
        <dl className="grid gap-2.5 grid-cols-2 sm:grid-cols-5 text-xs">
          <DetailField label="Component">
            {labels[slot.type] ?? slot.type ?? '—'}
          </DetailField>

          <DetailField label="Group">
            Group {slot.groupNumber ?? '—'}
          </DetailField>

          <DetailField label="Day">
            {days[slot.day] || '—'}
          </DetailField>

          <DetailField label="Time">
            {slot.startTime ?? '?'} – {slot.endTime ?? '?'}
          </DetailField>

          <DetailField label="Room">
            {slot.room ?? '—'}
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
      `Request ${result.status === 'APPROVED' ? 'approved' : 'rejected'}. The schedule remains Ready for Student Review.`
    );

    retry();
    onChanged?.();
  }

  // Open a native modal and restore focus when it closes.
  useEffect(() => {
    const dialog = dialogRef.current;
    const previousFocus = document.activeElement;

    dialog?.showModal?.();

    return () => {
      dialog?.close?.();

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
      className="m-auto max-h-[88vh] w-[92vw] max-w-3xl overflow-y-auto rounded-2xl border border-slate-200 dark:border-border bg-white dark:bg-card p-0 text-foreground shadow-2xl backdrop:bg-slate-900/60 backdrop:backdrop-blur-xs"
    >
      {/* ── TOP HEADER ── */}
      <div className="flex items-start justify-between gap-4 p-5 border-b border-slate-100 dark:border-border bg-slate-50/70 dark:bg-muted/30">
        <div className="flex items-center gap-3">
          <div className="flex size-10 items-center justify-center rounded-xl bg-[#364B62]/10 text-[#364B62] dark:bg-[#364B62]/30 dark:text-blue-300 shadow-2xs">
            <ArrowRightLeft className="size-5" />
          </div>
          <div>
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-muted-foreground block">
              Schedule Petition Review
            </span>
            <h2
              id="slot-change-details-title"
              className="text-base font-bold text-slate-900 dark:text-foreground tracking-tight"
            >
              Slot-Change Request Details
            </h2>
          </div>
        </div>

        <button
          type="button"
          onClick={onClose}
          disabled={decisionPending}
          aria-label="Close dialog"
          className="rounded-lg p-1.5 text-slate-400 hover:text-slate-600 hover:bg-slate-200/50 dark:hover:bg-muted transition-colors"
        >
          <X className="size-4" />
        </button>
      </div>

      {successMessage && (
        <div className="mx-5 mt-4 p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 text-xs text-emerald-800 dark:text-emerald-300">
          {successMessage}
        </div>
      )}

      <div
        className="space-y-4 p-5 text-xs"
        aria-busy={status === 'loading'}
      >
        {status === 'loading' && (
          <p role="status" className="text-xs text-slate-500">
            Loading request details…
          </p>
        )}

        {status === 'error' && (
          <div className="space-y-3 rounded-xl bg-red-50 p-4 border border-red-200 text-xs text-red-700">
            <p role="alert">{error}</p>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={retry}
            >
              Try again
            </Button>
          </div>
        )}

        {status === 'success' && data && (
          <>
            {/* 1. Student Identity & Course Hero Strip */}
            <div className="rounded-xl border border-slate-200 dark:border-border bg-slate-50/60 dark:bg-muted/20 p-3.5 space-y-2.5">
              <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                <User className="size-3 text-slate-500" />
                Student & Course Profile
              </div>

              <dl className="grid gap-3 sm:grid-cols-3">
                <DetailField label="Student">
                  <span>{data.studentName ?? 'Unavailable'}</span>
                  <span className="font-mono text-slate-400 font-normal ml-1">
                    ({data.studentNumber})
                  </span>
                </DetailField>

                <DetailField label="Course">
                  <span className="font-bold text-[#364B62] dark:text-blue-300">
                    {data.courseCode ?? '—'}
                  </span>
                  <span className="text-slate-500 font-normal block text-[11px]">
                    {data.courseName ?? ''}
                  </span>
                </DetailField>

                <DetailField label="Assigned Advisor">
                  {data.advisorName ?? 'Unassigned'}
                </DetailField>

                <DetailField label="Requested Component">
                  <Badge variant="outline" className="text-[11px] font-medium">
                    {labels[data.componentType] ?? data.componentType}
                  </Badge>
                </DetailField>

                <DetailField label="Current Status">
                  <Badge
                    className={
                      data.status === 'PENDING'
                        ? 'bg-amber-500/10 text-amber-700 border-amber-500/30'
                        : data.status === 'APPROVED'
                        ? 'bg-emerald-500/10 text-emerald-700 border-emerald-500/30'
                        : 'bg-red-500/10 text-red-700 border-red-500/30'
                    }
                  >
                    {labels[data.status] ?? data.status}
                  </Badge>
                </DetailField>

                <DetailField label="Submitted (Cairo)">
                  {formatDate(data.submittedAt)}
                </DetailField>
              </dl>
            </div>

            {/* 2. Student Preference Note Callout */}
            <div className="rounded-xl border border-amber-200/80 dark:border-amber-900/40 bg-amber-50/50 dark:bg-amber-950/20 p-3.5 space-y-1.5 shadow-2xs">
              <div className="text-[10px] font-bold uppercase tracking-wider text-amber-800 dark:text-amber-400 flex items-center gap-1.5">
                <MessageSquareQuote className="size-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
                Student Stated Conflict & Preference Note
              </div>
              <p className="text-xs text-slate-800 dark:text-slate-200 italic leading-relaxed whitespace-pre-wrap pl-1 border-l-2 border-amber-400 dark:border-amber-600">
                {data.preferenceNote || 'No student preference note recorded.'}
              </p>
            </div>

            {/* 3. Slot Summary */}
            <SlotSummary
              title="Current Scheduled Slot"
              slot={data.currentSlot}
            />

            {/* 4. Comparison Table & Action Decision Form */}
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
                title="Approved Replacement Slot"
                slot={data.replacementSlot}
              />
            )}

            {/* 5. Recorded Response Note if Decided */}
            {data.responseNote && (
              <section className="space-y-2 rounded-xl border border-slate-200 dark:border-border bg-slate-50/50 dark:bg-muted/20 p-3.5">
                <h3 className="font-bold text-xs text-slate-800 dark:text-foreground">
                  Recorded Staff Response
                </h3>
                <dl className="grid gap-3 sm:grid-cols-2">
                  <DetailField label="Responded by">
                    {data.responderName ?? 'Staff'} on {formatDate(data.respondedAt)}
                  </DetailField>
                  <DetailField label="Audit Note">
                    <span className="italic">"{data.responseNote}"</span>
                  </DetailField>
                </dl>
              </section>
            )}
          </>
        )}
      </div>
    </dialog>
  );
}
