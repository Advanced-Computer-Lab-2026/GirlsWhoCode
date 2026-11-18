import AdvisorPageHeader from "../../components/advising/AdvisorPageHeader.jsx";
import ScheduleStatusBadge from "../../components/advising/ScheduleStatusBadge.jsx";
import DetailActionLinks from "../../components/shared/DetailActionLinks.jsx";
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

function CoordinatorProfileDetails({ student, sections, actions }) {
  return <section className="student-details coordinator-student-details" aria-label="Student details">
    <header className="coordinator-identity-header">
      <div className="coordinator-identity-title">
        <p className="coordinator-section-kicker">Student Profile</p>
        <h1>{student.fullName || 'Student profile'}</h1>
        <dl className="coordinator-identity-meta">
          <div><dt>Student ID</dt><dd>{student.studentNumber || '—'}</dd></div>
          <div><dt>Student type</dt><dd>{displayStatus(student.studentType)}</dd></div>
          <div><dt>GUC email</dt><dd>{student.gucEmail || '—'}</dd></div>
        </dl>
      </div>
      <div className="coordinator-identity-status"><span>Scheduling status</span>{student.workflowStatus ? <ScheduleStatusBadge status={student.workflowStatus} /> : <strong>Not available</strong>}</div>
    </header>
    <nav className="coordinator-quick-actions" aria-label="Student academic actions"><span>Academic actions</span><DetailActionLinks actions={actions} /></nav>
    <div className="coordinator-profile-sections">
      {sections.map(({ title, description, fields, content, kind = 'academic' }) => <section key={title} className={`coordinator-profile-section coordinator-profile-section--${kind}`} aria-label={title}>
        <header><h2>{title}</h2>{description && <p className="coordinator-section-description">{description}</p>}</header>
        <div className="coordinator-profile-section-body">
          {fields && <dl>{fields.map(field => <DetailField key={field.label} {...field} />)}</dl>}
          {content}
        </div>
      </section>)}
    </div>
  </section>;
}

export function StudentDetails({
  student,
  actions = [],
  advisingFields = [],
  onAccountStatusUpdated,
  canManageAccount = false,
  sections,
}) {
  if (!student) return null;
  if (sections) return <CoordinatorProfileDetails student={student} sections={sections} actions={actions} />;

  const fields = [
    { label: "Faculty", value: student.faculty },
    { label: "Major", value: student.major },
    { label: "Current semester", value: student.currentSemester },
    { label: "Enrollment status", value: displayStatus(student.enrollmentStatus) },
    { label: "Academic standing", value: displayStatus(student.academicStanding) },
    { label: "Assigned advisor", value: student.assignedAdvisor?.fullName },
    { label: "Workflow status", value: student.workflowStatus ? <ScheduleStatusBadge status={student.workflowStatus} /> : "—" },
    { label: "Blocking step", value: displayBlockingStep(student.blockingStep) },
    { label: "Completed hours", value: student.completedHours },
    { label: "GPA", value: student.gpa },
    { label: "Account status", value: displayStatus(student.accountStatus) },
    { label: "Last workflow update (Cairo time)", value: displayUpdatedAt(student.workflowLastUpdatedAt) },
    ...advisingFields,
  ];

  return (
    <section className="student-details" aria-label="Student details">
      <AdvisorPageHeader eyebrow="" title="Student details" description="" />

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

          <DetailActionLinks actions={actions} />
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

export function StudentDetailsSkeleton({ compact = false }) {
  if (compact) return <section className="coordinator-profile-skeleton" role="status" aria-busy="true">
    <span className="sr-only">Loading student details...</span>
    <div className="coordinator-profile-skeleton-header" aria-hidden="true"><span className="acl-skeleton-line" /><span className="acl-skeleton-line" /></div>
    <div className="coordinator-profile-skeleton-actions" aria-hidden="true">{[0, 1, 2].map(item => <span className="acl-skeleton-line" key={item} />)}</div>
    {[0, 1, 2].map(section => <div className="coordinator-profile-skeleton-section" key={section} aria-hidden="true">{[0, 1, 2, 3].map(field => <div key={field}><span className="acl-skeleton-line" /><span className="acl-skeleton-line" /></div>)}</div>)}
  </section>;
  return (
    <section className="student-details" role="status" aria-busy="true">
      <span className="sr-only">Loading student details...</span>
      <div aria-hidden="true">
        <AdvisorPageHeader eyebrow="" title="Student details" description="" />
      </div>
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
