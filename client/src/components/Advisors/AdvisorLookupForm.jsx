import { AdvisorManagementEmptyState, AdvisorManagementResultSkeleton } from "./AdvisorManagementStates.jsx";
import { useId, useState } from "react";
import {
  Search,
  Mail,
  UserPlus,
  LoaderCircle,
} from "lucide-react";

import {
  lookupAdvisor,
  addAdvisor,
} from "../../services/advisorService.js";

import { AdvisorLookupResult } from "./AdvisorLookupResult.jsx";

import {
  getAdvisorDraft,
  setAdvisorDraft,
} from "./advisorDraftStore.js";

export function AdvisorLookupForm({ sideBySide = false }) {
  const id = useId();
  const draft = getAdvisorDraft("add");

  const [gucEmail, setGucEmail] = useState(
    draft.gucEmail || ""
  );

  const [advisor, setAdvisor] = useState(
    draft.advisor || null
  );

  const [error, setError] = useState(
    draft.error || ""
  );

  const [success, setSuccess] = useState(
    draft.success || ""
  );

  const [loading, setLoading] = useState(false);
  const [adding, setAdding] = useState(false);

  const busy = loading || adding;

  async function handleSubmit(event) {
    event.preventDefault();

    if (busy) return;

    setLoading(true);
    setError("");
    setSuccess("");
    setAdvisor(null);

    setAdvisorDraft("add", {
      gucEmail,
      error: "",
      success: "",
      advisor: null,
    });

    try {
      const data = await lookupAdvisor(
        gucEmail.trim()
      );

      setAdvisor(data);

      setAdvisorDraft("add", {
        advisor: data,
        error: "",
        success: "",
      });
    } catch (err) {
      const message =
        err.message || "Unable to find advisor.";

      setError(message);

      setAdvisorDraft("add", {
        error: message,
        advisor: null,
      });
    } finally {
      setLoading(false);
    }
  }

  async function handleAddAdvisor() {
    if (
      !advisor ||
      busy ||
      success ||
      advisor.isActive === true
    ) {
      return;
    }

    setAdding(true);
    setError("");
    setSuccess("");

    try {
      const result = await addAdvisor(
        advisor.gucEmail
      );

      const message =
        `${result.fullName} was added to the advising system.`;

      setAdvisor(result);
      setSuccess(message);

      setAdvisorDraft("add", {
        advisor: result,
        success: message,
        error: "",
      });
    } catch (err) {
      const message =
        err.message || "Unable to add advisor.";

      setError(message);

      setAdvisorDraft("add", {
        error: message,
      });
    } finally {
      setAdding(false);
    }
  }

  function handleEmailChange(event) {
    const value = event.target.value;

    setGucEmail(value);
    setAdvisor(null);
    setError("");
    setSuccess("");

    setAdvisorDraft("add", {
      gucEmail: value,
      advisor: null,
      error: "",
      success: "",
    });
  }

  return (
    <section
      className={`advisor-lookup-workspace${sideBySide ? " advisor-lookup-workspace--split" : ""}${sideBySide && advisor ? " advisor-lookup-workspace--has-result" : ""}`}
      aria-label="Add advisor"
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
            disabled={busy}
          />
        </div>

        <button
          type="submit"
          className="advisor-primary-button"
          disabled={busy}
        >
          {loading ? (
            <LoaderCircle
              size={18}
              className="animate-spin"
              aria-hidden="true"
            />
          ) : (
            <Search
              size={18}
              aria-hidden="true"
            />
          )}

          {loading
            ? "Searching..."
            : "Search Advisor"}
        </button>
      </form>

      <div className="advisor-lookup-feedback">
      {loading && (
        <AdvisorManagementResultSkeleton message="Searching for advisor..." />
      )}

      {!advisor && !error && !loading && (
        <AdvisorManagementEmptyState>
          Search for an advisor using their official GUC email.
        </AdvisorManagementEmptyState>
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
        <section
          className="advisor-lookup-result"
          aria-labelledby={`${id}-details`}
        >
          <h2 id={`${id}-details`}>
            Advisor Details
          </h2>

          <AdvisorLookupResult
            advisor={advisor}
          />

          {!success &&
            advisor.isActive !== true && (
              <div className="advisor-lookup-footer">
                <p>
                  Review the advisor details before
                  adding them to the committee.
                </p>

                <button
                  type="button"
                  className="advisor-primary-button"
                  onClick={handleAddAdvisor}
                  disabled={busy}
                >
                  {adding ? (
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

                  {adding
                    ? "Adding Advisor..."
                    : "Add Advisor"}
                </button>
              </div>
            )}
        </section>
      )}

      {success && (
        <div
          role="status"
          className="advisor-lookup-message advisor-lookup-message--success"
        >
          {success}
        </div>
      )}
      </div>
    </section>
  );
}