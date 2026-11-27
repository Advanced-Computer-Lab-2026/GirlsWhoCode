import { useEffect, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  XCircle,
  MessageSquareQuote,
  User,
  BookOpen,
} from "lucide-react";
import { ActionDialog } from "./ActionDialog.jsx";
import "./request-decision-dialog.css";

/**
 * RequestDecisionDialog
 *
 * A spacious, clear decision dialog for Coordinator petitions (Mandatory Course Removals, Exit Exams).
 * Built on the unified ActionDialog component following the GUC winter design system.
 *
 * Features:
 * - Uses shared ActionDialog with backdrop, focus trapping, header icon/title/close.
 * - Supports both Actionable Mode (for Pending requests) and Read-Only Mode (for processed requests).
 * - Clear, immediate visual distinction between Student, Course, Advisor, Reason, and Decision.
 */
export default function RequestDecisionDialog({
  open = true,
  title,
  description,
  courseLabel = "Course to Remove",
  approveLabel = "Approve Removal",
  rejectLabel = "Reject Removal",
  decision = null,
  onDecisionChange,
  details = [],
  noteLabel = "Coordinator Response Note",
  notePlaceholder,
  noteRequired = true,
  loading = false,
  error = "",
  readOnly = false,
  responseNote = "",
  onClose,
  onSubmit,
}) {
  const [note, setNote] = useState("");
  const [validationError, setValidationError] = useState("");

  const isApproval = decision === "APPROVED";
  const isRejection = decision === "REJECTED";

  useEffect(() => {
    if (open) {
      setNote("");
      setValidationError("");
    }
  }, [open]);

  if (!open) return null;

  async function handleSubmit(event) {
    event.preventDefault();
    if (readOnly) {
      onClose();
      return;
    }

    if (!decision) {
      setValidationError("Choose an approval or rejection before confirming.");
      return;
    }

    const trimmed = note.trim();
    if (noteRequired && !trimmed) {
      setValidationError("Please fill in this note to proceed.");
      return;
    }

    setValidationError("");
    if (onSubmit) {
      await onSubmit(trimmed);
    }
  }

  // Extract structured fields from details array
  const studentDetail = details.find((d) => /student/i.test(d.label));
  const courseDetail = details.find((d) => /course/i.test(d.label));
  const advisorDetail = details.find((d) => /advisor|requested by/i.test(d.label));
  const dateDetail = details.find((d) => /submitted|date/i.test(d.label));
  const reasonDetail = details.find((d) => /reason|justification/i.test(d.label));

  // Any remaining generic details
  const otherDetails = details.filter(
    (d) =>
      d !== studentDetail &&
      d !== courseDetail &&
      d !== advisorDetail &&
      d !== dateDetail &&
      d !== reasonDetail
  );

  const activeError = validationError || error;

  const defaultPlaceholder = isApproval
    ? "Enter confirmation note explaining approval rationale or conditions for the audit log..."
    : isRejection
    ? "Enter required explanation explaining why this petition is declined..."
    : "Choose a decision first, then enter the required audit note...";

  return (
    <ActionDialog
      open={open}
      onClose={onClose}
      title={
        title ||
        (readOnly ? "Request Details" : "Review request")
      }
      description={description}
      icon={isApproval ? CheckCircle2 : isRejection ? XCircle : AlertCircle}
      busy={loading}
      className="request-decision-dialog request-review-dialog"
    >
      <div className="request-review-content">
        {/* 1. Clear 2-Column Key Information */}
        <div className="request-review-metadata">
          {/* Student Column */}
          <div className="space-y-1">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1">
              <User className="size-3 text-slate-400" />
              Student
            </span>
            <div>
              {studentDetail ? (
                studentDetail.value
              ) : (
                <span className="text-sm font-semibold text-slate-900">—</span>
              )}
            </div>
          </div>

          {/* Course Column */}
          <div className="space-y-1">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1">
              <BookOpen className="size-3 text-slate-400" />
              {courseLabel}
            </span>
            <div>
              {courseDetail ? (
                courseDetail.value
              ) : (
                <span className="text-sm font-semibold text-slate-900">—</span>
              )}
            </div>
          </div>

          {/* Advisor & Date Row */}
          {advisorDetail && (
            <div className="space-y-1">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 block">
                Requested By Advisor
              </span>
              <div className="text-xs font-medium text-slate-800">
                {advisorDetail.value}
              </div>
            </div>
          )}

          {dateDetail && (
            <div className="space-y-1">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 block">
                Submitted (Cairo Time)
              </span>
              <div className="text-xs text-slate-600 font-medium">
                {dateDetail.value}
              </div>
            </div>
          )}

          {/* Any remaining details */}
          {otherDetails.map((d) => (
            <div key={d.label} className="space-y-1">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 block">
                {d.label}
              </span>
              <div className="text-xs font-medium text-slate-800">
                {d.value}
              </div>
            </div>
          ))}
        </div>

        {/* 2. Distinct Advisor Justification Section */}
        {reasonDetail && (
          <div className="request-review-justification space-y-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-amber-900 flex items-center gap-1.5">
              <MessageSquareQuote className="size-4 text-amber-700" />
              Advisor Stated Justification & Context
            </span>
            <p className="text-xs text-slate-800 italic leading-relaxed pl-3.5 border-l-3 border-amber-500 whitespace-pre-wrap">
              {typeof reasonDetail.value === "string"
                ? reasonDetail.value
                : reasonDetail.value}
            </p>
          </div>
        )}

        {/* 3. Read-Only Mode: Show Recorded Decision & Response Note */}
        {readOnly ? (
          <div className="request-review-recorded space-y-4 pt-1">
            <div className="flex items-center gap-2.5">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-600">
                Recorded Decision:
              </span>
              <span
                className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold ${
                  isApproval
                    ? "bg-emerald-100 text-emerald-900 border border-emerald-300"
                    : "bg-red-100 text-red-900 border border-red-300"
                }`}
              >
                {isApproval ? (
                  <CheckCircle2 className="size-3.5" />
                ) : (
                  <XCircle className="size-3.5" />
                )}
                {isApproval ? "Approved by Coordinator" : "Rejected by Coordinator"}
              </span>
            </div>

            {responseNote ? (
              <div className="space-y-1.5">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-600 block">
                  Recorded Coordinator Audit Note
                </span>
                <p className="text-xs text-slate-800 italic leading-relaxed pl-3.5 border-l-3 border-slate-300 whitespace-pre-wrap">
                  "{responseNote}"
                </p>
              </div>
            ) : (
              <p className="text-xs text-slate-500 italic">
                No response note recorded for this decision.
              </p>
            )}
          </div>
        ) : (
          <>
            {/* 4. Actionable Mode: Decision Switcher */}
            {onDecisionChange && (
              <div className="request-review-decisions" role="radiogroup" aria-label="Choose a decision">
                <span className="request-review-decision-label">Choose a decision</span>
                <button type="button" role="radio" disabled={loading} aria-checked={isApproval}
                  onClick={() => onDecisionChange("APPROVED")}>
                  <CheckCircle2 size={16} aria-hidden="true" />{approveLabel}
                </button>
                <button type="button" role="radio" disabled={loading} aria-checked={decision === "REJECTED"}
                  onClick={() => onDecisionChange("REJECTED")}>
                  <XCircle size={16} aria-hidden="true" />{rejectLabel}
                </button>
              </div>
            )}

            {/* 5. Audited Response Note Input */}
            <form onSubmit={handleSubmit} id="decision-dialog-form" className="space-y-3 pt-1" noValidate>
              <div className="space-y-1.5 action-dialog-field">
                <div className="flex items-center justify-between">
                  <label
                    htmlFor="decision-response-note"
                    className="text-xs font-bold text-slate-900 flex items-center gap-1"
                  >
                    {noteLabel}
                    {noteRequired && <span className="action-dialog-required">*</span>}
                  </label>
                  <span className="text-[11px] text-slate-500">
                    {isApproval
                      ? "Confirms exception reason"
                      : isRejection
                      ? "Required explanation sent to advisor"
                      : "Choose a decision before confirming"}
                  </span>
                </div>
                <textarea
                  id="decision-response-note"
                  rows={3}
                  value={note}
                  onChange={(e) => {
                    setNote(e.target.value);
                    if (validationError) setValidationError("");
                  }}
                  placeholder={notePlaceholder || defaultPlaceholder}
                  disabled={loading}
                  aria-invalid={Boolean(validationError)}
                  aria-describedby={validationError ? "decision-note-error" : undefined}
                  className={`action-dialog-field textarea ${
                    validationError
                      ? "border-red-500 focus:border-red-500 focus:ring-1 focus:ring-red-500/30"
                      : ""
                  }`}
                />
                {validationError && (
                  <p
                    id="decision-note-error"
                    role="alert"
                    className="flex items-center gap-1.5 text-xs text-red-600 font-medium mt-1"
                  >
                    <AlertCircle className="size-3.5 shrink-0 text-red-600" aria-hidden="true" />
                    <span>{validationError}</span>
                  </p>
                )}
              </div>

              {error && (
                <div
                  role="alert"
                  className="action-dialog-field-error p-3 rounded-xl bg-red-50 border border-red-200 text-xs flex items-center gap-2"
                >
                  <AlertCircle className="size-4 shrink-0 text-red-600" />
                  <span>{error}</span>
                </div>
              )}
            </form>
          </>
        )}

        {/* ── FOOTER ACTIONS ── */}
        <div className="action-dialog-footer">
          {readOnly ? (
            <button
              type="button"
              onClick={onClose}
              className="action-dialog-submit"
            >
              Close
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={onClose}
                disabled={loading}
                className="action-dialog-cancel"
              >
                Cancel
              </button>

              <button
                type="submit"
                form="decision-dialog-form"
                disabled={loading || !decision || (noteRequired && !note.trim())}
                className={`action-dialog-submit request-review-submit request-review-submit--${isApproval ? "approve" : "reject"} flex items-center gap-1.5`}
              >
                {isApproval ? (
                  <CheckCircle2 className="size-4" />
                ) : isRejection ? (
                  <XCircle className="size-4" />
                ) : (
                  <AlertCircle className="size-4" />
                )}
                {loading
                  ? "Recording..."
                  : isApproval
                  ? "Confirm Approval"
                  : isRejection
                  ? "Confirm Rejection"
                  : "Choose a decision"}
              </button>
            </>
          )}
        </div>
      </div>
    </ActionDialog>
  );
}
