
import { Link } from "react-router-dom";
import AccountStatusAction from "./AccountStatusAction";
import "./student-details.css";

function formatValue(value) {
  if (value === null || value === undefined || value === "") return "—";

  return String(value)
    .toLowerCase()
    .split("_")
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

function formatLastUpdated(value) {
  if (!value) return "—";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "—";
  }

  return new Intl.DateTimeFormat("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
    timeZone: "Africa/Cairo",
  }).format(date);
}

// Use the first and last name, without requiring a profile photograph.
function getInitials(fullName) {
  const names = String(fullName ?? "")
    .trim()
    .split(/\s+/)
    .filter(Boolean);

  if (!names.length) return "—";

  return [names[0], ...(names.length > 1 ? [names.at(-1)] : [])]
    .map((name) => Array.from(name)[0])
    .join("")
    .toUpperCase();
}

function DetailField({ label, value }) {
  return (
    <div className="student-details-field">
      <dt>{label}</dt>
      <dd>
        {value === "" || value === null || value === undefined
          ? "—"
          : value}
      </dd>
    </div>
  );
}

export function StudentDetails({
  student,
  mandatoryCoursesPath,
  onAccountStatusUpdated,
  canManageAccount = false,
  academicRecordsPath,
  schedulePath,
  schedulingReviewPath,
}) {
  if (!student) return null;

  const isAdvising = student.studentType === "ADVISING";

  const hasActions = Boolean(
    schedulePath ||
      schedulingReviewPath ||
      (isAdvising && (academicRecordsPath || mandatoryCoursesPath))
  );

  const fields = [
    ["Faculty", student.faculty],
    ["Major", student.major],
    ["Current semester", student.currentSemester],
    ["Enrollment status", formatValue(student.enrollmentStatus)],
    ["Academic standing", formatValue(student.academicStanding)],
    ["Advisor", student.assignedAdvisor?.fullName],
    ["Workflow status", formatValue(student.workflowStatus)],
    ["Blocking step", formatValue(student.blockingStep)],
    ["Completed hours", student.completedHours],
    ["GPA", student.gpa],
    ["Account status", formatValue(student.accountStatus)],
    [
      "Workflow last updated",
      formatLastUpdated(student.workflowLastUpdatedAt),
    ],
  ];

  return (
    <section
      className="student-details"
      aria-label="Student details"
    >
      <h1 className="student-details-title">
        Student details
      </h1>

      <div className="student-details-layout">
        <section
          className="student-details-profile"
          aria-label="Student identity"
        >
          <div
            className="student-details-avatar"
            aria-hidden="true"
          >
            {getInitials(student.fullName)}
          </div>

          <span
            className="student-details-accent"
            aria-hidden="true"
          />

          <div className="student-details-identity">
            <h2 className="student-details-name">
              {student.fullName ?? "Student details"}
            </h2>

            <p className="student-details-number">
              {student.studentNumber}
            </p>
          </div>

          <dl className="student-details-contact">
            <DetailField
              label="GUC email"
              value={student.gucEmail}
            />

            <DetailField
              label="Student type"
              value={
                <span className="student-details-type">
                  {formatValue(student.studentType)}
                </span>
              }
            />
          </dl>

          {hasActions && (
            <div className="student-details-actions">
              {academicRecordsPath && isAdvising && (
                <Link
                  to={academicRecordsPath}
                  className="student-details-primary"
                >
                  View Academic Records
                </Link>
              )}

              {schedulingReviewPath ? (
                <Link
                  to={schedulingReviewPath}
                  className="student-details-secondary"
                >
                  Schedule &amp; Preferences Review
                </Link>
              ) : schedulePath ? (
                <Link
                  to={schedulePath}
                  className="student-details-primary"
                >
                  View Schedule
                </Link>
              ) : null}

              {mandatoryCoursesPath && isAdvising && (
                <Link
                  to={mandatoryCoursesPath}
                  className="student-details-secondary"
                >
                  View mandatory courses
                </Link>
              )}
            </div>
          )}
        </section>

        <dl className="student-details-grid">
          {fields.map(([label, value]) => (
            <DetailField
              key={label}
              label={label}
              value={value}
            />
          ))}
        </dl>
      </div>

      {canManageAccount && (
        <section
          className="student-details-account"
          aria-label="Account Management"
        >
          <h3>Account Management</h3>

          <p>
            Activate or deactivate this user's account.
          </p>

          <div className="mt-4">
            <AccountStatusAction
              userId={student.userId}
              accountStatus={student.accountStatus}
              onUpdated={onAccountStatusUpdated}
            />
          </div>
        </section>
      )}
    </section>
  );
}

export function StudentDetailsSkeleton() {
  return (
    <section
      className="student-details"
      role="status"
      aria-busy="true"
    >
      <span className="sr-only">
        Loading student details...
      </span>

      <h1
        className="student-details-title"
        aria-hidden="true"
      >
        Student details
      </h1>

      <div
        className="student-details-layout"
        aria-hidden="true"
      >
        <div className="student-details-profile">
          <div className="student-details-skeleton student-details-avatar" />

          <span className="student-details-accent" />

          <div className="student-details-identity">
            <div className="student-details-skeleton student-details-skeleton-name" />

            <div className="student-details-skeleton student-details-skeleton-number" />
          </div>

          <div className="student-details-contact">
            {[0, 1].map((index) => (
              <div
                className="student-details-field"
                key={index}
              >
                <div className="student-details-skeleton student-details-skeleton-label" />

                <div className="student-details-skeleton student-details-skeleton-value" />
              </div>
            ))}
          </div>

          <div className="student-details-actions">
            <div className="student-details-skeleton student-details-skeleton-action" />
          </div>
        </div>

        <div className="student-details-grid">
          {Array.from(
            { length: 12 },
            (_, index) => (
              <div
                className="student-details-field"
                key={index}
              >
                <div className="student-details-skeleton student-details-skeleton-label" />

                <div className="student-details-skeleton student-details-skeleton-value" />
              </div>
            )
          )}
        </div>
      </div>
    </section>
  );
}
