import { Eye } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { DirectoryResultsSkeleton } from './DirectorySkeletons.jsx';
import TableWithoutCheckboxes from '@/components/advising/TableWithoutCheckboxes.jsx';
import TableWithCheckboxes from '@/components/advising/TableWithCheckboxes.jsx';
import { displayAdvisor, displayBlockingStep, displayUpdatedAt } from './presentation.js';
import { workflowNextStep, workflowStatusView } from './workflowGuidance.js';
import AdvisorDirectoryPagination from '@/components/advising/AdvisorDirectoryPagination.jsx';

function Status({ status }) {
  const view = workflowStatusView(status);
  return <span className={`acl-workflow-state acl-workflow-state--${view.tone}`} title={`Scheduling status: ${view.label}`}><span className="acl-workflow-state-dot" aria-hidden="true" />{view.label}</span>;
}

function NextStep({ student, scope }) {
  const action = workflowNextStep(student);
  const owner = action.owner === 'Advisor' && scope === 'mine' ? 'You' : action.owner;
  return (
    <span
      className={`acl-next-step acl-next-step--${action.tone}`}
      title={`Recorded blocking step: ${displayBlockingStep(student.blockingStep)}${action.confirmed ? '' : '. Next step inferred from workflow status or no step recorded.'}`}
    >
      {owner && <span className="acl-next-owner">{owner}</span>}
      <span className="acl-next-description">{action.text}</span>
    </span>
  );
}

const columns = (scope) => [
  { key: 'studentNumber', label: 'Student ID', render: student => <strong className="guc-reference-student-number">{student.studentNumber || '—'}</strong> },
  { key: 'fullName', label: 'Student', render: student => <span className="guc-directory-student-identity"><strong className="guc-reference-student-name">{student.fullName || '—'}</strong><small>{student.gucEmail || ''}</small></span> },
  { key: 'assignedAdvisor', label: 'Assigned advisor', render: student => displayAdvisor(student) },
  { key: 'major', label: 'Major', render: student => student.major || '—' },
  { key: 'workflowStatus', label: 'Progress', render: student => <Status status={student.workflowStatus} /> },
  { key: 'blockingStep', label: 'Next step · Blocker', render: student => <NextStep student={student} scope={scope} /> },
  { key: 'workflowUpdatedAt', label: 'Updated', render: student => <time dateTime={student.workflowUpdatedAt || undefined}>{displayUpdatedAt(student.workflowUpdatedAt)}</time> },
];

export function AdvisingDirectoryResults({
  students = [], meta, loading = false, error = false, onRetry,
  onSelectStudent, onPageChange, selectable = false, scope = 'all',
}) {
  if (loading) return <DirectoryResultsSkeleton />;
  if (error) return <div role="alert" className="guc-directory-results guc-directory-results--error"><p>Could not load students.</p><Button type="button" size="sm" onClick={onRetry}>Retry</Button></div>;
  const total = meta?.total ?? students.length;
  const page = meta?.page ?? 1;
  const pageSize = meta?.pageSize ?? meta?.limit ?? (students.length || 6);
  const Table = selectable ? TableWithCheckboxes : TableWithoutCheckboxes;
  return (
    <section className="guc-directory-results acl-directory-sheet" aria-label="Advising student results">
      <div className="acl-directory-table-scroll">
        <Table
          columns={columns(scope)} rows={students}
          getRowId={student => student.id}
          emptyMessage="No students match these filters. Try another view or clear filters."
          renderActions={student => (
            <Button type="button" variant="outline" size="sm" className="guc-reference-view-button guc-student-view-button"
              disabled={!onSelectStudent} onClick={() => onSelectStudent?.(student.id)}
              aria-label={`Open details for ${student.fullName || student.studentNumber}`}>
              <Eye size={16} aria-hidden="true" />
              <span>Open</span>
            </Button>
          )}
        />
      </div>
      <AdvisorDirectoryPagination page={page} pageSize={pageSize} total={total} onPageChange={onPageChange}/>
    </section>
  );
}
