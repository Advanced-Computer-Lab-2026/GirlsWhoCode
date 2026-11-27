import "./student-page-header.css";

export default function AdvisorPageHeader({
  eyebrow = "ADVISOR PORTAL",
  title = "Advising Students",
  description = "Manage your assigned students, track their progress, view academic details, and take advising actions.",
  totalStudents,
  action,
  headingRef,
  variant = "advisor",
}) {
  // Advising Student pages share the Academic Records header (see student-page-header.css).
  if (variant === "student") {
    return (
      <header className="student-page-header">
        <div className="student-page-header__copy">
          <h1 ref={headingRef} tabIndex={headingRef ? -1 : undefined}>{title}</h1>
          {description && <p className="student-page-header__subtitle">{description}</p>}
        </div>
        {action && <div className="student-page-header__aside">{action}</div>}
      </header>
    );
  }

  return (
    <header className="guc-reference-advisor-header">
      <div className="guc-reference-advisor-copy">
        {eyebrow && (
          <p className="guc-reference-advisor-eyebrow guc-header-animate-eyebrow">
            {eyebrow}
          </p>
        )}

        <h1 ref={headingRef} tabIndex={headingRef ? -1 : undefined} className="guc-header-animate-title">
          {title}
        </h1>

        {description && (
          <p className="guc-reference-advisor-description guc-header-animate-description">
            {description}
          </p>
        )}
      </div>

      {Number.isFinite(Number(totalStudents)) &&
        totalStudents != null && (
          <div
            className="guc-reference-advisor-count"
            aria-label={`${totalStudents} students in directory`}
          >
            <strong>
              {Number(totalStudents).toLocaleString("en-US")}
            </strong>
            <span>Students in directory</span>
          </div>
        )}

      {action && (
        <div className="guc-reference-advisor-action">
          {action}
        </div>
      )}
    </header>
  );
}
