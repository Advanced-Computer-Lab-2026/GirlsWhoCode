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
  decision = "APPROVED",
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
    : "Enter required explanation explaining why this petition is declined...";

  return (
    <ActionDialog
      open={open}
      onClose={onClose}
      title={
        title ||
        (readOnly
          ? "Request Details"
          : isApproval
          ? "Approve Petition"
          : "Reject Petition")
      }
      description={description}
      icon={isApproval ? CheckCircle2 : XCircle}
      busy={loading}
      className="request-decision-dialog"
    >
      <div className="space-y-6 text-xs">
        {/* 1. Clear 2-Column Key Information */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pb-4 border-b border-amber-200/60 action-dialog-context">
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
          <div className="space-y-2 pb-4 border-b border-amber-200/60">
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
          <div className="space-y-4 pt-1">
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
              <div className="space-y-2.5">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-600 block">
                  Coordinator Action
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => onDecisionChange("APPROVED")}
                    className={`p-3.5 rounded-xl border-2 text-left transition-all duration-200 flex items-start gap-3 cursor-pointer ${
                      isApproval
                        ? "border-emerald-600 bg-emerald-50/80 text-emerald-950 shadow-xs"
                        : "border-slate-300 bg-white text-slate-600 hover:bg-slate-50"
                    }`}
                  >
                    <div
                      className={`size-4 rounded-full border-2 flex items-center justify-center shrink-0 mt-0.5 transition-colors duration-200 ${
                        isApproval
                          ? "border-emerald-600 bg-emerald-600 text-white"
                          : "border-slate-300"
                      }`}
                    >
                      {isApproval && <div className="size-1.5 rounded-full bg-white" />}
                    </div>
                    <div>
                      <div className="font-bold text-xs text-slate-900">
                        {approveLabel}
                      </div>
                      <div className="text-[11px] text-slate-500 leading-snug mt-0.5">
                        Grant course exception & confirm audit record
                      </div>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => onDecisionChange("REJECTED")}
                    className={`p-3.5 rounded-xl border-2 text-left transition-all duration-200 flex items-start gap-3 cursor-pointer ${
                      !isApproval
                        ? "border-red-600 bg-red-50/80 text-red-950 shadow-xs"
                        : "border-slate-300 bg-white text-slate-600 hover:bg-slate-50"
                    }`}
                  >
                    <div
                      className={`size-4 rounded-full border-2 flex items-center justify-center shrink-0 mt-0.5 transition-colors duration-200 ${
                        !isApproval
                          ? "border-red-600 bg-red-600 text-white"
                          : "border-slate-300"
                      }`}
                    >
                      {!isApproval && <div className="size-1.5 rounded-full bg-white" />}
                    </div>
                    <div>
                      <div className="font-bold text-xs text-slate-900">
                        {rejectLabel}
                      </div>
                      <div className="text-[11px] text-slate-500 leading-snug mt-0.5">
                        Decline exception & return explanation to advisor
                      </div>
                    </div>
                  </button>
                </div>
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
                      : "Required explanation sent to advisor"}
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
                disabled={loading}
                className={`action-dialog-submit flex items-center gap-1.5 ${
                  isApproval ? "bg-emerald-700 hover:bg-emerald-800" : "bg-red-700 hover:bg-red-800"
                }`}
              >
                {isApproval ? (
                  <CheckCircle2 className="size-4" />
                ) : (
                  <XCircle className="size-4" />
                )}
                {loading
                  ? "Recording..."
                  : isApproval
                  ? "Confirm Approval"
                  : "Confirm Rejection"}
              </button>
            </>
          )}
        </div>
      </div>
    </ActionDialog>
  );
}
