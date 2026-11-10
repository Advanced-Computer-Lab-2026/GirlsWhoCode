import { AdvisorManagementEmptyState, AdvisorManagementResultSkeleton } from "./AdvisorManagementStates.jsx";
import { useId, useState } from "react";
import {
  Mail,
  UserMinus,
  LoaderCircle,
} from "lucide-react";

import { removeAdvisor } from "../../services/advisorService.js";
import { AdvisorLookupResult } from "./AdvisorLookupResult.jsx";

import {
  getAdvisorDraft,
  setAdvisorDraft,
} from "./advisorDraftStore.js";

export function RemoveAdvisorForm() {
  const id = useId();
  const draft = getAdvisorDraft("remove");

  const [gucEmail, setGucEmail] = useState(
    draft.gucEmail || ""
  );

  const [advisor, setAdvisor] = useState(
    draft.advisor || null
  );

  const [error, setError] = useState(
    draft.error || ""
  );

  const [loading, setLoading] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault();

    if (loading) return;

    setLoading(true);
    setError("");
    setAdvisor(null);

    setAdvisorDraft("remove", {
      gucEmail,
      error: "",
      advisor: null,
    });

    try {
      const data = await removeAdvisor(
        gucEmail.trim()
      );

      setAdvisor(data);
      setGucEmail("");

      setAdvisorDraft("remove", {
        advisor: data,
        gucEmail: "",
        error: "",
      });
    } catch (err) {
      const message =
        err.message || "Unable to remove advisor.";

      setError(message);

      setAdvisorDraft("remove", {
        error: message,
        advisor: null,
      });
    } finally {
      setLoading(false);
    }
  }

  function handleEmailChange(event) {
    const value = event.target.value;

    setGucEmail(value);
    setAdvisor(null);
    setError("");

    setAdvisorDraft("remove", {
      gucEmail: value,
      advisor: null,
      error: "",
    });
  }

  return (
    <section
      className="advisor-lookup-workspace"
      aria-label="Remove advisor"
    >
      <form
        className="advisor-lookup-toolbar"
        onSubmit={handleSubmit}
      >
        <label htmlFor={`${id}-email`}>
          Advisor GUC email
        </label>

        <div className="advisor-lookup-input">
          <Mail size={20} aria-hidden="true" />

          <input
            id={`${id}-email`}
            name="gucEmail"
            type="email"
            value={gucEmail}
            onChange={handleEmailChange}
            placeholder="name@guc.edu.eg"
            required
            disabled={loading}
          />
        </div>

        <button
          type="submit"
          className="advisor-primary-button advisor-remove-button"
          disabled={loading}
        >
          {loading ? (
            <LoaderCircle
              size={18}
              className="animate-spin"
              aria-hidden="true"
            />
          ) : (
            <UserMinus
              size={18}
              aria-hidden="true"
            />
          )}

          {loading
            ? "Removing..."
            : "Remove Advisor"}
        </button>
      </form>

      {!advisor && !error && !loading && (
        <AdvisorManagementEmptyState>
          Enter the advisor’s official GUC email to remove their committee membership.
        </AdvisorManagementEmptyState>
      )}

      {loading && (
        <AdvisorManagementResultSkeleton message="Removing advisor membership..." />
      )}

      {error && (
        <div
          role="alert"
          className="advisor-lookup-message advisor-lookup-message--error"
        >
          {error}
        </div>
      )}

      {advisor && (
        <>
          <div
            role="status"
            className="advisor-lookup-message advisor-lookup-message--success"
          >
            {advisor.fullName} was removed from the
            advising committee.
          </div>

          <section
            className="advisor-lookup-result"
            aria-labelledby={`${id}-details`}
          >
            <h2 id={`${id}-details`}>
              Advisor Details
            </h2>

            <AdvisorLookupResult advisor={advisor} />
          </section>
        </>
      )}
    </section>
  );
}