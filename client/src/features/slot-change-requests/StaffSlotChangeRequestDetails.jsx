import { SkeletonLine } from '../student-scheduling/SchedulingContentSkeleton.jsx';
import { useEffect, useId, useRef, useState } from 'react';
import { Button } from '../../components/ui/button.jsx';
import { Badge } from '../../components/ui/badge.jsx';
import {
  ArrowRightLeft,
  MessageSquareQuote,
  Clock,
  User,
  BookOpen,
  X,
  CheckCircle2,
  XCircle,
  AlertCircle,
  Calendar,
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

export function StaffSlotChangeRequestDetails({
  requestId,
  onClose,
  onChanged,
  embedded = false,
}) {
  const dialogRef = useRef(null);
  const titleId = useId();
  const Container = embedded ? 'section' : 'dialog';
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
      `Request successfully ${result.status === 'APPROVED' ? 'approved' : 'rejected'}. The schedule remains Ready for Student Review.`
    );
    retry();
    onChanged?.();
  }

  // Open native dialog modal
  useEffect(() => {
    if (embedded) return;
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
  }, [embedded]);

  const isPending = data?.status === 'PENDING';
  const isApproved = data?.status === 'APPROVED';
  const isRejected = data?.status === 'REJECTED';

  return (
    <Container
      aria-labelledby={titleId}
      {...(embedded ? {
        className: 'student-request-inline text-foreground',
      } : {
        ref: dialogRef,
        onCancel: (event) => {
          event.preventDefault();
          if (!decisionPending) onClose();
        },
        className: 'm-auto max-h-[90vh] w-[94vw] max-w-2xl overflow-y-auto rounded-2xl border border-slate-200 dark:border-border bg-white dark:bg-card p-0 text-foreground shadow-2xl backdrop:bg-slate-900/60 backdrop:backdrop-blur-xs',
      })}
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
              id={titleId}
              className="text-base font-bold text-slate-900 dark:text-foreground tracking-tight"
            >
              {isPending ? 'Slot-Change Petition & Placement' : 'Slot-Change Request Details'}
            </h2>
          </div>
        </div>

        <button
          type="button"
          onClick={onClose}
          disabled={decisionPending}
          aria-label="Close dialog"
          className="rounded-lg p-1.5 text-slate-400 hover:text-slate-600 hover:bg-slate-200/50 dark:hover:bg-muted transition-colors cursor-pointer"
        >
          <X className="size-4" />
        </button>
      </div>

      {successMessage && (
        <div className="mx-6 mt-4 p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 text-xs text-emerald-800 dark:text-emerald-300">
          {successMessage}
        </div>
      )}

      <div
        className="space-y-6 px-6 py-5 text-xs"
        aria-busy={status === 'loading'}
      >
        {status === 'loading' && (
          <div role="status" aria-label="Loading request details" className="space-y-4 py-4">
            <SkeletonLine width="65%" height={20} />
            <SkeletonLine width="90%" />
            <SkeletonLine width="75%" />
          </div>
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
            {/* ── 1. CLEAR UNBOXED 2-COLUMN METADATA GRID (NO NESTED CARDS) ── */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 pb-5 border-b border-slate-100 dark:border-border/60">
              {/* Student Column */}
              <div className="space-y-1">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1">
                  <User className="size-3 text-slate-400" />
                  Student
                </span>
                <div>
                  <span className="text-sm font-bold text-slate-900 dark:text-foreground">
                    {data.studentName ?? 'Name unavailable'}
                  </span>
                  <span className="ml-1.5 font-mono text-xs text-slate-500">
                    ({data.studentNumber})
                  </span>
                </div>
              </div>

              {/* Course Column */}
              <div className="space-y-1">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1">
                  <BookOpen className="size-3 text-slate-400" />
                  Course & Component
                </span>
                <div className="flex items-center gap-2">
                  <span className="text-sm font-bold text-[#364B62] dark:text-blue-300">
                    {data.courseCode ?? '—'}
                  </span>
                  <Badge variant="outline" className="text-[10px] font-medium">
                    {labels[data.componentType] ?? data.componentType}
                  </Badge>
                </div>
                {data.courseName && (
                  <p className="text-slate-500 text-[11px] truncate">
                    {data.courseName}
                  </p>
                )}
              </div>

              {/* Assigned Advisor */}
              <div className="space-y-1">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 block">
                  Assigned Advisor
                </span>
                <span className="text-xs font-medium text-slate-800 dark:text-slate-200">
                  {data.advisorName ?? 'Unassigned'}
                </span>
              </div>

              {/* Submission Date & Status */}
              <div className="space-y-1">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 block">
                  Submitted (Cairo Time)
                </span>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs text-slate-600 dark:text-slate-400 font-medium">
                    {formatDate(data.submittedAt)}
                  </span>
                  <Badge
                    data-request-status={data.status}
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
                </div>
              </div>
            </div>

            {/* ── 2. DISTINCT STUDENT PREFERENCE NOTE (AMBER ACCENT BAR) ── */}
            <div className="space-y-1.5 pb-5 border-b border-slate-100 dark:border-border/60">
              <span className="text-[11px] font-bold uppercase tracking-wider text-amber-800 dark:text-amber-400 flex items-center gap-1.5">
                <MessageSquareQuote className="size-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
                Student Stated Conflict & Preference Note
              </span>
              <p className="text-xs text-slate-800 dark:text-slate-200 italic leading-relaxed pl-3 border-l-3 border-amber-400 dark:border-amber-500 whitespace-pre-wrap">
                {data.preferenceNote || 'No student preference note recorded.'}
              </p>
            </div>

            {/* ── 3. READ-ONLY MODE (FOR ALREADY PROCESSED REQUESTS) ── */}
            {!isPending ? (
              <div className="space-y-4 pt-1">
                {/* Resolution Summary Banner */}
                <div
                  className={`p-4 rounded-xl border flex items-start gap-3 ${
                    isApproved
                      ? 'bg-emerald-50/70 border-emerald-200 text-emerald-900'
                      : 'bg-red-50/70 border-red-200 text-red-900'
                  }`}
                >
                  {isApproved ? (
                    <CheckCircle2 className="size-5 text-emerald-600 shrink-0 mt-0.5" />
                  ) : (
                    <XCircle className="size-5 text-red-600 shrink-0 mt-0.5" />
                  )}
                  <div className="space-y-1 text-xs">
                    <span className="font-bold text-sm block">
                      Petition {isApproved ? 'Approved' : 'Rejected'}
                    </span>
                    <p className="text-slate-600 dark:text-slate-400">
                      Processed by <strong>{data.responderName ?? 'Staff'}</strong> on {formatDate(data.respondedAt)}.
                    </p>
                    {data.responseNote && (
                      <p className="italic pt-1 text-slate-800 dark:text-slate-200">
                        "{data.responseNote}"
                      </p>
                    )}
                  </div>
                </div>

                {/* Slot Summary for Approved Requests */}
                {isApproved && data.replacementSlot && (
                  <div className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/80 space-y-2">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block">
                      Approved Placement Meeting
                    </span>
                    <div className="flex flex-wrap items-center gap-3 text-xs font-medium text-slate-800">
                      <span>Group {data.replacementSlot.groupNumber ?? '—'}</span>
                      <span>·</span>
                      <span>{days[data.replacementSlot.day] || '—'}</span>
                      <span>·</span>
                      <span>{data.replacementSlot.startTime ?? '?'}–{data.replacementSlot.endTime ?? '?'}</span>
                      <span>·</span>
                      <span>Room {data.replacementSlot.room ?? '—'}</span>
                    </div>
                  </div>
                )}
              </div>
            ) : (
              /* ── 4. PENDING MODE: COMPARISON & DECISION TOGGLE ── */
              <StaffSlotChangeComparison
                requestId={requestId}
                request={data}
                onDecided={handleDecided}
                onPendingChange={setDecisionPending}
                onReloadRequest={retry}
                decisionPending={decisionPending}
              />
            )}
          </>
        )}
      </div>
    </Container>
  );
}
