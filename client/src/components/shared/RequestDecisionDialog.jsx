import { useEffect, useState } from "react";
import {
  X,
  AlertCircle,
  CheckCircle2,
  XCircle,
  MessageSquareQuote,
  Clock,
  User,
  BookOpen,
} from "lucide-react";
import { Button } from "@/components/ui/button";

/**
 * RequestDecisionDialog
 *
 * A structured, executive decision dialog for Academic Coordinator petitions.
 * Features high visual hierarchy:
 * 1. Hero Identity (Who & What)
 * 2. Advisor Justification Callout (The Why)
 * 3. High-contrast Decision Switcher (Approve vs Reject)
 * 4. Audited Response Note Input
 */
export default function RequestDecisionDialog({
  open = true,
  title,
  description,
  decision = "APPROVED",
  onDecisionChange,
  details = [],
  noteLabel = "Coordinator Response Note",
  notePlaceholder,
  noteRequired = true,
  loading = false,
  error = "",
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

  // Separate reason/justification from general metadata for distinct visual hierarchy
  const reasonItem = details.find((d) =>
    /justification|reason|note/i.test(d.label)
  );
  const metadataItems = details.filter(
    (d) => !/justification|reason|note/i.test(d.label)
  );

  const activeError = validationError || error;

  const defaultPlaceholder = isApproval
    ? "Enter confirmation note explaining approval rationale or conditions..."
    : "Enter required justification explaining why this petition is declined...";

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
        className="w-full max-w-lg rounded-2xl border border-slate-200 dark:border-border bg-white dark:bg-card shadow-2xl overflow-hidden my-6 animate-in zoom-in-95 duration-150"
      >
        {/* ── TOP HEADER ── */}
        <div className="flex items-start justify-between gap-4 p-5 border-b border-slate-100 dark:border-border bg-slate-50/70 dark:bg-muted/30">
          <div className="flex items-center gap-3">
            <div
              className={`flex size-10 items-center justify-center rounded-xl shadow-2xs transition-all duration-200 ${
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
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-muted-foreground block">
                Coordinator Audit Review
              </span>
              <h2
                id="decision-dialog-title"
                className="text-base font-bold text-slate-900 dark:text-foreground tracking-tight"
              >
                {title || (isApproval ? "Approve Petition" : "Reject Petition")}
              </h2>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            disabled={loading}
            aria-label="Close dialog"
            className="rounded-lg p-1.5 text-slate-400 hover:text-slate-600 hover:bg-slate-200/50 dark:hover:bg-muted transition-colors"
          >
            <X className="size-4" />
          </button>
        </div>

        {/* ── MAIN CONTENT BODY ── */}
        <div className="p-5 space-y-4 text-xs">
          {/* 1. Hero Identity & Scope Strip */}
          {metadataItems.length > 0 && (
            <div className="rounded-xl border border-slate-200 dark:border-border bg-slate-50/60 dark:bg-muted/20 p-3.5 space-y-2.5">
              <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                <User className="size-3 text-slate-500" />
                Petition Target & Scope
              </div>
              <div className="grid grid-cols-2 gap-3">
                {metadataItems.map(({ label, value }) => (
                  <div key={label} className="min-w-0">
                    <span className="text-[11px] text-slate-500 dark:text-muted-foreground block">
                      {label}
                    </span>
                    <div className="font-semibold text-slate-900 dark:text-foreground text-xs mt-0.5 break-words">
                      {value ?? "—"}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* 2. Distinct Advisor Justification Callout ("The Why") */}
          {reasonItem && (
            <div className="rounded-xl border border-amber-200/80 dark:border-amber-900/40 bg-amber-50/50 dark:bg-amber-950/20 p-3.5 space-y-1.5 shadow-2xs">
              <div className="text-[10px] font-bold uppercase tracking-wider text-amber-800 dark:text-amber-400 flex items-center gap-1.5">
                <MessageSquareQuote className="size-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
                Advisor Justification & Context
              </div>
              <p className="text-xs text-slate-800 dark:text-slate-200 italic leading-relaxed whitespace-pre-wrap pl-1 border-l-2 border-amber-400 dark:border-amber-600">
                {typeof reasonItem.value === "string"
                  ? reasonItem.value
                  : reasonItem.value}
              </p>
            </div>
          )}

          {/* 3. High-Contrast Decision Switcher */}
          {onDecisionChange && (
            <div className="space-y-1.5 pt-1">
              <label className="text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-muted-foreground block">
                Select Your Decision
              </label>
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => onDecisionChange("APPROVED")}
                  className={`p-3 rounded-xl border-2 text-left transition-all flex items-start gap-2.5 ${
                    isApproval
                      ? "border-emerald-600 bg-emerald-50/80 dark:bg-emerald-950/40 text-emerald-950 dark:text-emerald-100 shadow-2xs"
                      : "border-slate-200 dark:border-border bg-white dark:bg-card text-slate-600 dark:text-muted-foreground hover:bg-slate-50"
                  }`}
                >
                  <div
                    className={`size-4 rounded-full border-2 flex items-center justify-center shrink-0 mt-0.5 ${
                      isApproval
                        ? "border-emerald-600 bg-emerald-600 text-white"
                        : "border-slate-300"
                    }`}
                  >
                    {isApproval && <div className="size-1.5 rounded-full bg-white" />}
                  </div>
                  <div>
                    <div className="font-bold text-xs text-slate-900 dark:text-foreground">
                      Approve Request
                    </div>
                    <div className="text-[10px] text-slate-500 dark:text-muted-foreground leading-tight mt-0.5">
                      Grant course exception & confirm audit
                    </div>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => onDecisionChange("REJECTED")}
                  className={`p-3 rounded-xl border-2 text-left transition-all flex items-start gap-2.5 ${
                    !isApproval
                      ? "border-red-600 bg-red-50/80 dark:bg-red-950/40 text-red-950 dark:text-red-100 shadow-2xs"
                      : "border-slate-200 dark:border-border bg-white dark:bg-card text-slate-600 dark:text-muted-foreground hover:bg-slate-50"
                  }`}
                >
                  <div
                    className={`size-4 rounded-full border-2 flex items-center justify-center shrink-0 mt-0.5 ${
                      !isApproval
                        ? "border-red-600 bg-red-600 text-white"
                        : "border-slate-300"
                    }`}
                  >
                    {!isApproval && <div className="size-1.5 rounded-full bg-white" />}
                  </div>
                  <div>
                    <div className="font-bold text-xs text-slate-900 dark:text-foreground">
                      Reject Request
                    </div>
                    <div className="text-[10px] text-slate-500 dark:text-muted-foreground leading-tight mt-0.5">
                      Decline exception & notify advisor
                    </div>
                  </div>
                </button>
              </div>
            </div>
          )}

          {/* 4. Audited Response Note Input */}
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
                <span className="text-[10px] text-slate-400">
                  Visible to Advisor in audit log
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
                className="w-full rounded-xl border border-slate-300 dark:border-input bg-white dark:bg-background px-3 py-2.5 text-xs text-slate-900 dark:text-foreground placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#364B62] focus:border-transparent transition-all shadow-2xs"
              />
            </div>

            {activeError && (
              <div
                role="alert"
                className="flex items-center gap-2 rounded-xl bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-800/40 p-2.5 text-xs font-medium text-red-700 dark:text-red-300"
              >
                <AlertCircle className="size-4 shrink-0 text-red-600" />
                <span>{activeError}</span>
              </div>
            )}
          </form>
        </div>

        {/* ── FOOTER ACTIONS ── */}
        <div className="p-4 bg-slate-50/80 dark:bg-muted/30 border-t border-slate-100 dark:border-border flex items-center justify-end gap-2.5">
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
              ? "Saving Decision..."
              : isApproval
              ? "Confirm Approval"
              : "Confirm Rejection"}
          </Button>
        </div>
      </div>
    </div>
  );
}
