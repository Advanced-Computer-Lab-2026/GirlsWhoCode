

import { Button } from '@/components/ui/button';
import { DirectoryResultsSkeleton } from './DirectorySkeletons.jsx';
import TableWithoutCheckboxes from '@/components/advising/TableWithoutCheckboxes.jsx';
import TableWithCheckboxes from '@/components/advising/TableWithCheckboxes.jsx';
import {
  displayAdvisor,
  displayBlockingStep,
  displayUpdatedAt,
  isInactiveStudent,
  studentDirectoryRowClassName,
} from './presentation.js';
import {
  workflowNextStep,
  workflowStatusView,
} from './workflowGuidance.js';
import AdvisorDirectoryPagination from '@/components/advising/AdvisorDirectoryPagination.jsx';

// Combined Progress + Next Action badge
function WorkflowBadge({ student, scope }) {
  const view = workflowStatusView(student.workflowStatus);
  const action = workflowNextStep(student);

  const owner =
    action.owner === 'Advisor' && scope === 'mine'
      ? 'You'
      : action.owner;

  const nextAction =
    action.text === 'No action needed'
      ? 'No action'
      : action.text === 'No step recorded'
        ? 'No step recorded'
        : action.text;

  return (
    <span
      className={`acl-workflow-badge acl-workflow-state--${view.tone}`}
      title={`Scheduling status: ${view.label}. Recorded blocking step: ${displayBlockingStep(student.blockingStep)}${action.confirmed ? '' : '. Next step inferred from workflow status or no step recorded.'}${owner ? ` Next action owner: ${owner}.` : ''}`}
    >
      <span className="acl-workflow-badge-title">
        {view.label}
      </span>

      <span className="acl-workflow-badge-subtitle">
        {nextAction}
      </span>
    </span>
  );
}

// Table columns
const columns = (scope, onSelectStudent) => [
  {
    key: 'studentNumber',
    label: 'Student ID',
    render: student => (
      <strong className="guc-reference-student-number">
        {student.studentNumber || '—'}
      </strong>
    ),
  },
  {
    key: 'fullName',
    label: 'Student',
    render: student => (
      <span className="guc-directory-student-identity">
        <button
          type="button"
          className="guc-directory-student-link"
          disabled={!onSelectStudent}
          onClick={event => {
            event.stopPropagation();
            onSelectStudent?.(student.id);
          }}
          aria-label={`Open details for ${student.fullName || student.studentNumber}`}
        >
          {student.fullName || '—'}
        </button>

        <small>{student.gucEmail || ''}</small>
        {isInactiveStudent(student) && (
          <span className="sr-only">Inactive account</span>
        )}
      </span>
    ),
  },
  {
    key: 'assignedAdvisor',
    label: 'Assigned advisor',
    render: student => displayAdvisor(student),
  },
  {
    key: 'major',
    label: 'Major',
        render: student =>
      student.major === 'DMET'
        ? <span className="guc-directory-major-dmet">DMET</span>
        : student.major || '—',
  },
  {
    key: 'workflowStatus',
    label: 'Workflow Status',
    render: student => (
      <WorkflowBadge student={student} scope={scope} />
    ),
  },
  {
    key: 'workflowUpdatedAt',
    label: 'Updated',
    render: student => (
      <time dateTime={student.workflowUpdatedAt || undefined}>
        {displayUpdatedAt(student.workflowUpdatedAt)}
      </time>
    ),
  },
];

export function AdvisingDirectoryResults({
  students = [],
  meta,
  loading = false,
  error = false,
  onRetry,
  onSelectStudent,
  onPageChange,
  selectable = false,
  scope = 'all',
}) {
  if (loading) return <DirectoryResultsSkeleton />;

  if (error) {
    return (
      <div
        role="alert"
        className="guc-directory-results guc-directory-results--error"
      >
        <p>Could not load students.</p>
        <Button
          type="button"
          size="sm"
          onClick={onRetry}
        >
          Retry
        </Button>
      </div>
    );
  }

  const total = meta?.total ?? students.length;
  const page = meta?.page ?? 1;
  const pageSize =
    meta?.pageSize ??
    meta?.limit ??
    (students.length || 6);

  const Table = selectable
    ? TableWithCheckboxes
    : TableWithoutCheckboxes;

  return (
    <section
      className="guc-directory-results acl-directory-sheet"
      aria-label="Advising student results"
    >
      <div className="acl-directory-table-scroll">
        <Table
          columns={columns(scope, onSelectStudent)}
          rows={students}
          getRowId={student => student.id}
          getRowClassName={studentDirectoryRowClassName}
          emptyMessage="No students match these filters. Try another view or clear filters."
          onRowClick={
            onSelectStudent
              ? student => onSelectStudent(student.id)
              : undefined
          }
        />
      </div>

      <AdvisorDirectoryPagination
        page={page}
        pageSize={pageSize}
        total={total}
        onPageChange={onPageChange}
      />
    </section>
  );
}
