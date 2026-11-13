
export default function AdvisorPageHeader({
  eyebrow = "ADVISOR PORTAL",
  title = "Advising Students",
  description = "Manage your assigned students, track their progress, view academic details, and take advising actions.",
  totalStudents,
  action,
}) {
  return (
    <header className="guc-reference-advisor-header">
      <div className="guc-reference-advisor-copy">
        <p className="guc-reference-advisor-eyebrow guc-header-animate-eyebrow">
          {eyebrow}
        </p>

        <h1 className="guc-header-animate-title">
          {title}
        </h1>

        <p className="guc-reference-advisor-description guc-header-animate-description">
          {description}
        </p>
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
