export function AdvisorLookupResult({ advisor }) {
  if (!advisor) {
    return null;
  }

  return (
    <dl className="advisor-lookup-details">
      <div>
        <dt>Full Name</dt>
        <dd>{advisor.fullName || "—"}</dd>
      </div>

      <div>
        <dt>GUC Email</dt>
        <dd>{advisor.gucEmail || "—"}</dd>
      </div>

      {typeof advisor.isActive === "boolean" && (
        <div>
          <dt>Committee Membership</dt>

          <dd>
            <span className="advisor-membership-badge">
              {advisor.isActive
                ? "Active"
                : "Not registered"}
            </span>
          </dd>
        </div>
      )}
    </dl>
  );
}