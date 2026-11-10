import { Mail } from "lucide-react";

export function AdvisorManagementEmptyState({ children }) {
  return (
    <div className="advisor-management-empty">
      <Mail size={36} strokeWidth={1.5} aria-hidden="true" />
      <p>{children}</p>
    </div>
  );
}

export function AdvisorManagementResultSkeleton({
  message = "Loading advisor details...",
  assignment = false,
}) {
  return (
    <div className="advisor-management-loading" role="status" aria-busy="true">
      <span className="sr-only">{message}</span>
      <div className="advisor-management-loading-fields" aria-hidden="true">
        {Array.from({ length: assignment ? 2 : 3 }, (_, index) => (
          <div className="advisor-management-loading-field" key={index}>
            <span className="advisor-management-skeleton advisor-management-skeleton-label" />
            <span className="advisor-management-skeleton advisor-management-skeleton-value" />
          </div>
        ))}
      </div>
    </div>
  );
}

export function AdvisorManagementFormSkeleton({ assignment = false }) {
  return (
    <div className="advisor-management-form-loading" role="status" aria-busy="true">
      <span className="sr-only">Loading advisor management form...</span>
      <div className="advisor-management-loading-fields" aria-hidden="true">
        {Array.from({ length: assignment ? 2 : 1 }, (_, index) => (
          <div className="advisor-management-loading-field" key={index}>
            <span className="advisor-management-skeleton advisor-management-skeleton-label" />
            <span className="advisor-management-skeleton advisor-management-skeleton-input" />
          </div>
        ))}
      </div>
      <div className="advisor-management-loading-actions" aria-hidden="true">
        <span className="advisor-management-skeleton advisor-management-skeleton-button" />
        {assignment && <span className="advisor-management-skeleton advisor-management-skeleton-button" />}
      </div>
    </div>
  );
}
