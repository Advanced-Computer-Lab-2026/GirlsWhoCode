import { useEffect, useState } from "react";
import { X, AlertCircle, CheckCircle2, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";

/**
 * RequestDecisionDialog
 *
 * A reusable, compact modal dialog for Coordinator and Staff petition decisions (Approve / Reject).
 * Adheres to our UI/UX rule: Short, focused confirmation rather than an endless multi-step popup.
 *
 * Props:
 * - open: boolean
 * - title: string
 * - description: string
 * - decision: 'APPROVED' | 'REJECTED'
 * - details: Array<{ label: string, value: React.ReactNode }>
 * - noteLabel: string (default: "Decision note")
 * - notePlaceholder: string
 * - noteRequired: boolean (default: true)
 * - loading: boolean
 * - error: string
 * - onClose: () => void
 * - onSubmit: (note: string) => Promise<void> | void
 */
export default function RequestDecisionDialog({
  open = true,
  title,
  description,
  decision,
  details = [],
  noteLabel = "Decision note",
  notePlaceholder = "Enter note or reason for this decision...",
  noteRequired = true,
  loading = false,
  error = "",
  onClose,
  onSubmit,
}) {
  const [note, setNote] = useState("");
  const [validationError, setValidationError] = useState("");

  const isApproval = decision === "APPROVED";
  const dialogTitle =
    title ?? (isApproval ? "Approve Request" : "Reject Request");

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
      setValidationError("A decision note is required.");
      return;
    }

    setValidationError("");
    if (onSubmit) {
      await onSubmit(trimmed);
    }
  }

  const activeError = validationError || error;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 animate-in fade-in duration-150"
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
        className="w-full max-w-lg rounded-xl border border-border bg-card p-6 shadow-xl text-card-foreground"
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-4 mb-4">
          <div className="flex items-center gap-2.5">
            {isApproval ? (
              <div className="flex size-9 items-center justify-center rounded-full bg-emerald-100 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-400">
                <CheckCircle2 className="size-5" aria-hidden="true" />
              </div>
            ) : (
              <div className="flex size-9 items-center justify-center rounded-full bg-red-100 text-red-700 dark:bg-red-950/50 dark:text-red-400">
                <XCircle className="size-5" aria-hidden="true" />
              </div>
            )}
            <div>
              <h2
                id="decision-dialog-title"
                className="text-lg font-semibold tracking-tight text-foreground"
              >
                {dialogTitle}
              </h2>
              {description && (
                <p className="text-xs text-muted-foreground mt-0.5">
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
            className="rounded-md p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground transition-colors"
          >
            <X className="size-4" />
          </button>
        </div>

        {/* Details list */}
        {details.length > 0 && (
          <dl className="mb-5 grid grid-cols-2 gap-2.5 rounded-lg border border-border/60 bg-muted/30 p-3 text-xs">
            {details.map(({ label, value }) => (
              <div key={label}>
                <dt className="font-medium text-muted-foreground">{label}</dt>
                <dd className="font-semibold text-foreground truncate">{value ?? "—"}</dd>
              </div>
            ))}
          </dl>
        )}

        {/* Form */}
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label
              htmlFor="decision-response-note"
              className="block text-xs font-semibold text-foreground mb-1.5"
            >
              {noteLabel} {noteRequired && <span className="text-destructive">*</span>}
            </label>
            <textarea
              id="decision-response-note"
              rows={3}
              value={note}
              onChange={(e) => {
                setNote(e.target.value);
                if (validationError) setValidationError("");
              }}
              placeholder={notePlaceholder}
              disabled={loading}
              className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50"
            />
          </div>

          {activeError && (
            <div
              role="alert"
              className="flex items-center gap-2 rounded-md bg-destructive/10 p-2.5 text-xs font-medium text-destructive"
            >
              <AlertCircle className="size-4 shrink-0" />
              <span>{activeError}</span>
            </div>
          )}

          <div className="flex items-center justify-end gap-2.5 pt-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={onClose}
              disabled={loading}
            >
              Cancel
            </Button>

            <Button
              type="submit"
              size="sm"
              disabled={loading}
              className={
                isApproval
                  ? "bg-emerald-600 hover:bg-emerald-700 text-white font-medium"
                  : "bg-destructive hover:bg-destructive/90 text-destructive-foreground font-medium"
              }
            >
              {loading
                ? "Submitting…"
                : isApproval
                  ? "Confirm Approval"
                  : "Confirm Rejection"}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
