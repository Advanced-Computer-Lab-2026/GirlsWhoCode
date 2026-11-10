import { AdvisorManagementEmptyState, AdvisorManagementResultSkeleton } from "./AdvisorManagementStates.jsx";
import { useId, useState } from "react";
import {
  GraduationCap,
  Mail,
  UserPlus,
  RefreshCw,
  LoaderCircle,
} from "lucide-react";

import { assignAdvisor } from "../../services/advisorService.js";
import { AdvisorAssignmentResult } from "./AdvisorAssignmentResult.jsx";

import {
  getAdvisorDraft,
  setAdvisorDraft,
} from "./advisorDraftStore.js";

export function AdvisorAssignmentForm() {
  const id = useId();
  const draft = getAdvisorDraft("assign");

  const [studentGucEmail, setStudentGucEmail] =
    useState(draft.studentGucEmail || "");

  const [advisorGucEmail, setAdvisorGucEmail] =
    useState(draft.advisorGucEmail || "");

  const [result, setResult] = useState(
    draft.result || null
  );

  const [error, setError] = useState(
    draft.error || ""
  );

  const [pendingAction, setPendingAction] =
    useState(null);

  const busy = pendingAction !== null;

  async function handleSubmit(event) {
    event.preventDefault();

    if (busy) return;

    const action =
      event.nativeEvent.submitter?.value;

    if (!["assign", "reassign"].includes(action)) {
      setError("Please select Assign or Reassign.");
      return;
    }

    setPendingAction(action);
    setError("");
    setResult(null);

    setAdvisorDraft("assign", {
      studentGucEmail,
      advisorGucEmail,
      error: "",
      result: null,
    });

    try {
      const data = await assignAdvisor(
        studentGucEmail.trim(),
        advisorGucEmail.trim(),
        action
      );

      setResult(data);

      setAdvisorDraft("assign", {
        result: data,
        error: "",
      });
    } catch (err) {
      const message =
        err.message || "Unable to update assignment.";

      setError(message);

      setAdvisorDraft("assign", {
        error: message,
        result: null,
      });
    } finally {
      setPendingAction(null);
    }
  }

  function handleEmailChange(name, value) {
    if (name === "studentGucEmail") {
      setStudentGucEmail(value);
    } else {
      setAdvisorGucEmail(value);
    }

    setError("");
    setResult(null);

    setAdvisorDraft("assign", {
      [name]: value,
      error: "",
      result: null,
    });
  }

  return (
    <section
      className="advisor-lookup-workspace"
      aria-label="Assign or reassign advisor"
    >
      <form
        className="advisor-assignment-toolbar"
        onSubmit={handleSubmit}
      >
        <div className="advisor-assignment-fields">
          <div className="advisor-assignment-field">
            <label htmlFor={`${id}-student`}>
              Advising student GUC email
            </label>

            <div className="advisor-lookup-input">
              <GraduationCap
                size={20}
                aria-hidden="true"
              />

              <input
                id={`${id}-student`}
                name="studentGucEmail"
                type="email"
                value={studentGucEmail}
                onChange={(event) =>
                  handleEmailChange(
                    "studentGucEmail",
                    event.target.value
                  )
                }
                placeholder="student@student.guc.edu.eg"
                required
                disabled={busy}
              />
            </div>
          </div>

          <div className="advisor-assignment-field">
            <label htmlFor={`${id}-advisor`}>
              Advisor GUC email
            </label>

            <div className="advisor-lookup-input">
              <Mail
                size={20}
                aria-hidden="true"
              />

              <input
                id={`${id}-advisor`}
                name="advisorGucEmail"
                type="email"
                value={advisorGucEmail}
                onChange={(event) =>
                  handleEmailChange(
                    "advisorGucEmail",
                    event.target.value
                  )
                }
                placeholder="advisor@guc.edu.eg"
                required
                disabled={busy}
              />
            </div>
          </div>
        </div>

        <div className="advisor-assignment-actions">
          <button
            type="submit"
            name="action"
            value="assign"
            className="advisor-primary-button"
            disabled={busy}
          >
            {pendingAction === "assign" ? (
              <LoaderCircle
                size={18}
                className="animate-spin"
                aria-hidden="true"
              />
            ) : (
              <UserPlus
                size={18}
                aria-hidden="true"
              />
            )}

            {pendingAction === "assign"
              ? "Assigning..."
              : "Assign Advisor"}
          </button>

          <button
            type="submit"
            name="action"
            value="reassign"
            className="advisor-primary-button advisor-secondary-button"
            disabled={busy}
          >
            {pendingAction === "reassign" ? (
              <LoaderCircle
                size={18}
                className="animate-spin"
                aria-hidden="true"
              />
            ) : (
              <RefreshCw
                size={18}
                aria-hidden="true"
              />
            )}

            {pendingAction === "reassign"
              ? "Reassigning..."
              : "Reassign Advisor"}
          </button>
        </div>
      </form>

      {!result && !error && !busy && (
        <AdvisorManagementEmptyState>
          Assign an advisor to a student, or reassign the student to a different advisor.
        </AdvisorManagementEmptyState>
      )}

      {busy && (
        <AdvisorManagementResultSkeleton
          assignment
          message={pendingAction === "reassign"
            ? "Updating the student's advisor..."
            : "Assigning advisor..."}
        />
      )}

      {error && (
        <div
          role="alert"
          className="advisor-lookup-message advisor-lookup-message--error"
        >
          {error}
        </div>
      )}

      <AdvisorAssignmentResult result={result} />
    </section>
  );
}