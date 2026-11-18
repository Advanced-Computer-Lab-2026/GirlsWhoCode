import { useEffect, useState } from "react";
import {
  X,
  AlertCircle,
  CheckCircle2,
  XCircle,
  MessageSquareQuote,
  User,
  BookOpen,
} from "lucide-react";
import { Button } from "@/components/ui/button";

/**
 * RequestDecisionDialog
 *
 * A spacious, clear, and unboxed decision dialog for Coordinator petitions.
 * Features:
 * - Generous width (max-w-2xl) and breathable typography.
 * - No nested cards or card slop.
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
    function handleEscape(event) {
      if (event.key === "Escape" && !loading) {
        onClose();
      }
    }

    if (open) {
      document.addEventListener("keydown", handleEscape);
    }
    return () => {
      document.removeEventListener("keydown", handleEscape);
    };
  }, [open, loading, onClose]);

  if (!open) return null;

  async function handleSubmit(event) {
    event.preventDefault();
    if (readOnly) {
      onClose();
      return;
    }

    const trimmed = note.trim();
    if (noteRequired && !trimmed) {
      setValidationError("A response note is required for the audit record.");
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
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs animate-in fade-in duration-150 overflow-y-auto"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !loading) {
          onClose();
        }
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="decision-dialog-title"
        aria-describedby={description ? "decision-dialog-description" : undefined}
        className="w-full max-w-2xl rounded-2xl border border-slate-200 dark:border-border bg-white dark:bg-card shadow-2xl overflow-hidden my-6 transition-all duration-200"
      >
        {/* ── TOP HEADER ── */}
        <div className="flex items-center justify-between gap-4 px-7 py-5 border-b border-slate-100 dark:border-border bg-slate-50/60 dark:bg-muted/30">
          <div className="flex items-center gap-3">
            <div
              className={`flex size-10 items-center justify-center rounded-xl transition-all duration-200 ${
                isApproval
                  ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-400"
                  : "bg-red-100 text-red-700 dark:bg-red-950/60 dark:text-red-400"
              }`}
            >
              {isApproval ? (
                <CheckCircle2 className="size-5" />
              ) : (
                <XCircle className="size-5" />
              )}
            </div>
            <div>
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 block">
                {readOnly ? "Processed Request Record" : "Coordinator Audit Review"}
              </span>
              <h2
                id="decision-dialog-title"
                className="text-lg font-bold text-slate-900 dark:text-foreground tracking-tight"
              >
                {title || (readOnly ? "Request Details" : isApproval ? "Approve Petition" : "Reject Petition")}
              </h2>
              {description && (
                <p id="decision-dialog-description" className="text-xs text-slate-600 dark:text-muted-foreground">
                  {description}
                </p>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            disabled={loading}
            aria-label="Close dialog"
            className="rounded-lg p-2 text-slate-400 hover:text-slate-600 hover:bg-slate-200/50 dark:hover:bg-muted transition-colors"
          >
            <X className="size-4" />
          </button>
        </div>

        {/* ── MAIN CONTENT (AIRY, UNBOXED, NO NESTED CARDS) ── */}
        <div className="px-7 py-6 space-y-6">
          {/* 1. Clear 2-Column Key Information */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 pb-5 border-b border-slate-100 dark:border-border/60">
            {/* Student Column */}
            <div className="space-y-1.5">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1">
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
            <div className="space-y-1.5">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1">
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
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 block">
                  Requested By Advisor
                </span>
                <div className="text-xs font-medium text-slate-800 dark:text-slate-200">
                  {advisorDetail.value}
                </div>
              </div>
            )}

            {dateDetail && (
              <div className="space-y-1">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 block">
                  Submitted (Cairo Time)
                </span>
                <div className="text-xs text-slate-600 dark:text-slate-400 font-medium">
                  {dateDetail.value}
                </div>
              </div>
            )}

            {/* Any remaining details */}
            {otherDetails.map((d) => (
              <div key={d.label} className="space-y-1">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 block">
                  {d.label}
                </span>
                <div className="text-xs font-medium text-slate-800 dark:text-slate-200">
                  {d.value}
                </div>
              </div>
            ))}
          </div>

          {/* 2. Distinct Advisor Justification Section */}
          {reasonDetail && (
            <div className="space-y-2 pb-5 border-b border-slate-100 dark:border-border/60">
              <span className="text-[11px] font-bold uppercase tracking-wider text-amber-800 dark:text-amber-400 flex items-center gap-1.5">
                <MessageSquareQuote className="size-4 text-amber-600 dark:text-amber-400" />
                Advisor Stated Justification & Context
              </span>
              <p className="text-sm text-slate-800 dark:text-slate-200 italic leading-relaxed pl-3.5 border-l-3 border-amber-400 dark:border-amber-500 whitespace-pre-wrap">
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
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  Recorded Decision:
                </span>
                <span
                  className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold ${
                    isApproval
                      ? "bg-emerald-50 text-emerald-800 border border-emerald-200"
                      : "bg-red-50 text-red-800 border border-red-200"
                  }`}
                >
                  {isApproval ? <CheckCircle2 className="size-3.5" /> : <XCircle className="size-3.5" />}
                  {isApproval ? "Approved by Coordinator" : "Rejected by Coordinator"}
                </span>
              </div>

              {responseNote ? (
                <div className="space-y-1.5">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 block">
                    Recorded Coordinator Audit Note
                  </span>
                  <p className="text-xs text-slate-800 dark:text-slate-200 italic leading-relaxed pl-3.5 border-l-3 border-slate-300 dark:border-slate-600 whitespace-pre-wrap">
                    "{responseNote}"
                  </p>
                </div>
              ) : (
                <p className="text-xs text-slate-400 italic">
                  No response note recorded for this decision.
                </p>
              )}
            </div>
          ) : (
            <>
              {/* 4. Actionable Mode: Decision Switcher */}
              {onDecisionChange && (
                <div className="space-y-2.5">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-muted-foreground block">
                    Coordinator Action
                  </span>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <button
                      type="button"
                      onClick={() => onDecisionChange("APPROVED")}
                      className={`p-3.5 rounded-xl border-2 text-left transition-all duration-200 flex items-start gap-3 ${
                        isApproval
                          ? "border-emerald-600 bg-emerald-50/70 dark:bg-emerald-950/40 text-emerald-950 dark:text-emerald-100 shadow-xs"
                          : "border-slate-200 dark:border-border bg-white dark:bg-card text-slate-600 dark:text-muted-foreground hover:bg-slate-50"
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
                        <div className="font-bold text-sm text-slate-900 dark:text-foreground">
                          {approveLabel}
                        </div>
                        <div className="text-xs text-slate-500 dark:text-muted-foreground leading-snug mt-0.5">
                          Grant course exception & confirm audit record
                        </div>
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => onDecisionChange("REJECTED")}
                      className={`p-3.5 rounded-xl border-2 text-left transition-all duration-200 flex items-start gap-3 ${
                        !isApproval
                          ? "border-red-600 bg-red-50/70 dark:bg-red-950/40 text-red-950 dark:text-red-100 shadow-xs"
                          : "border-slate-200 dark:border-border bg-white dark:bg-card text-slate-600 dark:text-muted-foreground hover:bg-slate-50"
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
                        <div className="font-bold text-sm text-slate-900 dark:text-foreground">
                          {rejectLabel}
                        </div>
                        <div className="text-xs text-slate-500 dark:text-muted-foreground leading-snug mt-0.5">
                          Decline exception & return explanation to advisor
                        </div>
                      </div>
                    </button>
                  </div>
                </div>
              )}

              {/* 5. Audited Response Note Input */}
              <form onSubmit={handleSubmit} id="decision-dialog-form" className="space-y-3 pt-1">
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label
                      htmlFor="decision-response-note"
                      className="text-xs font-bold text-slate-900 dark:text-foreground flex items-center gap-1"
                    >
                      {noteLabel}
                      {noteRequired && <span className="text-red-500 font-bold">*</span>}
                    </label>
                    <span className="text-[11px] text-slate-400">
                      {isApproval ? "Confirms exception reason" : "Required explanation sent to advisor"}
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
                    className="w-full rounded-xl border border-slate-300 dark:border-input bg-white dark:bg-background p-3 text-xs text-slate-900 dark:text-foreground placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#364B62] focus:border-transparent transition-all shadow-2xs leading-relaxed"
                  />
                </div>

                {activeError && (
                  <div
                    role="alert"
                    className="flex items-center gap-2 rounded-xl bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-800/40 p-3 text-xs font-medium text-red-700 dark:text-red-300"
                  >
                    <AlertCircle className="size-4 shrink-0 text-red-600" />
                    <span>{activeError}</span>
                  </div>
                )}
              </form>
            </>
          )}
        </div>

        {/* ── FOOTER ACTIONS ── */}
        <div className="px-7 py-4 bg-slate-50/60 dark:bg-muted/30 border-t border-slate-100 dark:border-border flex items-center justify-end gap-3">
          {readOnly ? (
            <Button
              type="button"
              size="sm"
              onClick={onClose}
              className="bg-slate-800 hover:bg-slate-900 text-white font-semibold px-5"
            >
              Close
            </Button>
          ) : (
            <>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={onClose}
                disabled={loading}
                className="text-slate-700 hover:bg-slate-100"
              >
                Cancel
              </Button>

              <Button
                type="submit"
                form="decision-dialog-form"
                size="sm"
                disabled={loading || (noteRequired && !note.trim())}
                className={`font-semibold shadow-xs gap-1.5 transition-all duration-200 ${
                  isApproval
                    ? "bg-emerald-600 hover:bg-emerald-700 text-white"
                    : "bg-red-600 hover:bg-red-700 text-white"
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
              </Button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
