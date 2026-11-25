
import { useEffect, useState } from "react";
import { AlertCircle, X } from "lucide-react";

import { Button } from "../ui/button.jsx";

import {
  decideMandatoryCourseRemovalRequest,
} from "../../api/mandatoryCourseRemovals.js";

export default function RemovalDecisionDialog({
  request,
  decision,
  onClose,
  onSuccess,
}) {
  const [responseNote, setResponseNote] = useState("");
  const [noteError, setNoteError] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const isApproval = decision === "APPROVED";

  useEffect(() => {
    function handleEscape(event) {
      if (event.key === "Escape" && !loading) {
        onClose();
      }
    }

    document.addEventListener("keydown", handleEscape);

    return () => {
      document.removeEventListener("keydown", handleEscape);
    };
  }, [loading, onClose]);

  async function handleSubmit(event) {
    event.preventDefault();

    if (!responseNote.trim()) {
      setNoteError("Please fill in this note to proceed.");
      return;
    }

    setLoading(true);
    setError("");
    setNoteError("");

    try {
      await decideMandatoryCourseRemovalRequest(
        request.id,
        {
          decision,
          responseNote: responseNote.trim(),
        }
      );

      onSuccess();

} catch (err) {
  const status = err.response?.status;
  const code = err.response?.data?.error?.code;
  const message =
    err.response?.data?.error?.message ??
    err.message ??
    "Failed to process the request.";

  console.error("Mandatory course removal decision failed:", {
    requestId: request.id,
    decision,
    status,
    code,
    message,
    response: err.response?.data,
  });

  setError(
    [status, code].filter(Boolean).join(" · ")
      ? `${[status, code].filter(Boolean).join(" · ")}: ${message}`
      : message
  );
}

  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !loading) {
          onClose();
        }
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="removal-dialog-title"
        aria-describedby="removal-dialog-description"
        className="w-full max-w-lg rounded-xl bg-white p-6 shadow-xl"
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2
              id="removal-dialog-title"
              className="text-xl font-semibold text-[#2D1E20]"
            >
              {isApproval
                ? "Approve Removal Request"
                : "Reject Removal Request"}
            </h2>

            <p
              id="removal-dialog-description"
              className="mt-1 text-sm text-[#52494B]"
            >
              {request.studentNumber ?? "Student"} ·{" "}
              {request.courseCode ?? "Course"}
            </p>
          </div>

          <button
            type="button"
            aria-label="Close dialog"
            disabled={loading}
            onClick={onClose}
            className="rounded-md p-1 text-[#52494B] hover:bg-[#F8F4EE]"
          >
            <X size={20} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-6 space-y-5">
          <div className="rounded-lg bg-[#F8F4EE] p-4">
            <p className="text-sm font-semibold text-[#2D1E20]">
              Advisor's Request Reason
            </p>

            <p className="mt-2 whitespace-pre-wrap text-sm text-[#52494B]">
              {request.reason || "No reason provided."}
            </p>
          </div>

          <div className="rounded-lg border border-[#EADACD] p-3">
            <p className="text-sm text-[#52494B]">
              {isApproval
                ? "Approval removes this course from the mandatory requirements for the selected term and any editable advising draft schedule."
                : "Rejection keeps the course mandatory and leaves the schedule unchanged."}
            </p>
          </div>

          <div className="space-y-2">
            <label
              htmlFor="removal-response-note"
              className="block text-sm font-medium text-[#2D1E20]"
            >
              Coordinator Response Note *
            </label>

            <textarea
              id="removal-response-note"
              value={responseNote}
              onChange={(event) => {
                setResponseNote(event.target.value);
                if (noteError) setNoteError("");
              }}
              placeholder="Explain your decision..."
              rows={4}
              maxLength={2000}
              required
              disabled={loading}
              aria-invalid={Boolean(noteError)}
              aria-describedby={noteError ? "removal-note-error" : undefined}
              className={`w-full resize-y rounded-lg border ${
                noteError ? "border-[#9B2226] bg-red-50/20" : "border-[#EADACD] bg-white"
              } p-3 text-sm text-[#2D1E20] outline-none focus:border-[#7A1C19] focus:ring-2 focus:ring-[#7A1C19]/15`}
            />

            {noteError && (
              <p
                id="removal-note-error"
                role="alert"
                className="flex items-center gap-1.5 text-xs text-[#9B2226] font-medium"
              >
                <AlertCircle className="size-3.5 shrink-0 text-[#9B2226]" aria-hidden="true" />
                <span>{noteError}</span>
              </p>
            )}

            <p className="text-right text-xs text-[#52494B]">
              {responseNote.length}/2000
            </p>
          </div>

          {error && (
            <p role="alert" className="text-sm text-[#9B2226]">
              {error}
            </p>
          )}

          <div className="flex justify-end gap-3">
            <Button
              type="button"
              variant="outline"
              onClick={onClose}
              disabled={loading}
            >
              Cancel
            </Button>

            <Button
              type="submit"
              disabled={loading}
              className={
                isApproval
                  ? "bg-[#2D5A43] text-white hover:bg-[#244A37]"
                  : "bg-[#9B2226] text-white hover:bg-[#801B20]"
              }
            >
              {loading
                ? "Processing..."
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
