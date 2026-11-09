export default function AdvisorPageHeader({
  eyebrow = "ADVISOR PORTAL",
  title = "Advising Students",
  description = "Manage your assigned students, track their progress, view academic details, and take advising actions.",
}) {
  return (
    <header className="guc-reference-advisor-header">
      <div className="guc-reference-advisor-copy">
        <p className="guc-reference-advisor-eyebrow">
          {eyebrow}
        </p>

        <h1>{title}</h1>

        <p className="guc-reference-advisor-description">
          {description}
        </p>
      </div>

      <div
        className="guc-reference-advisor-photo"
        role="img"
        aria-label="German University in Cairo campus"
      />
    </header>
  );
}