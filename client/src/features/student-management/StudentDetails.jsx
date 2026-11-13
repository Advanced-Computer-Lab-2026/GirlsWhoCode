import { Link } from "react-router-dom";
import AccountStatusAction from "./AccountStatusAction";

import {
  displayBlockingStep,
  displayStatus,
  displayUpdatedAt,
} from "../advising-directory/presentation.js";

// Use the first and last name, without requiring a profile photograph.
function getInitials(fullName) {
  const names = String(fullName ?? "").trim().split(/\s+/).filter(Boolean);
  if (!names.length) return "—";
  return [names[0], ...(names.length > 1 ? [names.at(-1)] : [])]
    .map((name) => Array.from(name)[0])
    .join("")
    .toUpperCase();
}

function DetailField({ label, value, note }) {
  return (
    <div className="student-details-field">
      <dt>{label}</dt>
      <dd>
        {value === "" || value === null || value === undefined ? "—" : value}
        {note && <span className="student-details-note">{note}</span>}
      </dd>
    </div>
  );
}

export function StudentDetails({
  student,
  actions = [],
  advisingFields = [],
  onAccountStatusUpdated,
  canManageAccount = false,
}) {
  if (!student) return null;

  const fields = [
    { label: "Faculty", value: student.faculty },
    { label: "Major", value: student.major },
    { label: "Current semester", value: student.currentSemester },
    { label: "Enrollment status", value: displayStatus(student.enrollmentStatus) },
    { label: "Academic standing", value: displayStatus(student.academicStanding) },
    { label: "Assigned advisor", value: student.assignedAdvisor?.fullName },
    { label: "Workflow status", value: displayStatus(student.workflowStatus) },
    { label: "Blocking step", value: displayBlockingStep(student.blockingStep) },
    { label: "Completed hours", value: student.completedHours },
    { label: "GPA", value: student.gpa },
    { label: "Account status", value: displayStatus(student.accountStatus) },
    { label: "Last workflow update (Cairo time)", value: displayUpdatedAt(student.workflowLastUpdatedAt) },
    ...advisingFields,
  ];

  return (
    <section className="student-details" aria-label="Student details">
      <h1 className="student-details-title">Student details</h1>

      <div className="student-details-layout">
        <section className="student-details-profile" aria-label="Student identity">
          <div className="student-details-avatar" aria-hidden="true">
            {getInitials(student.fullName)}
          </div>
          <span className="student-details-accent" aria-hidden="true" />
          <div className="student-details-identity">
            <h2 className="student-details-name">
              {student.fullName ?? "Student details"}
            </h2>
            <p className="student-details-number">{student.studentNumber}</p>
          </div>

          <dl className="student-details-contact">
            <DetailField label="GUC email" value={student.gucEmail} />
            <DetailField
              label="Student type"
              value={<span className="student-details-type">{displayStatus(student.studentType)}</span>}
            />
          </dl>

          {actions.length > 0 && (
            <div className="student-details-actions">
              {actions.map(({ label, to, state, primary }) => (
                <Link
                  key={to}
                  to={to}
                  state={state}
                  className={primary ? "student-details-primary" : "student-details-secondary"}
                >
                  {label}
                </Link>
              ))}
            </div>
          )}
        </section>

        <dl className="student-details-grid">
          {fields.map(({ label, value, note }) => (
            <DetailField key={label} label={label} value={value} note={note} />
          ))}
        </dl>
      </div>

      {canManageAccount && (
        <section className="student-details-account" aria-label="Account Management">
          <h3>Account Management</h3>
          <p>Activate or deactivate this user's account.</p>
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
    <section className="student-details" role="status" aria-busy="true">
      <span className="sr-only">Loading student details...</span>
      <h1 className="student-details-title" aria-hidden="true">Student details</h1>
      <div className="student-details-layout" aria-hidden="true">
        <div className="student-details-profile">
          <div className="student-details-skeleton student-details-avatar" />
          <span className="student-details-accent" />
          <div className="student-details-identity">
            <div className="student-details-skeleton student-details-skeleton-name" />
            <div className="student-details-skeleton student-details-skeleton-number" />
          </div>
          <div className="student-details-contact">
            {[0, 1].map((index) => (
              <div className="student-details-field" key={index}>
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
          {Array.from({ length: 12 }, (_, index) => (
            <div className="student-details-field" key={index}>
              <div className="student-details-skeleton student-details-skeleton-label" />
              <div className="student-details-skeleton student-details-skeleton-value" />
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
