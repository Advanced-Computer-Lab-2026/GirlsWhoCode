import { ArrowUpRight, ChevronLeft, ChevronRight } from 'lucide-react';

const actionCopy = {
  ADVISOR_DRAFT_REQUIRED: 'Draft a schedule',
  ADVISOR_REVIEW_REQUIRED: 'Review the schedule',
  ADVISOR_CHANGE_REVIEW_REQUIRED: 'Review requested changes',
};

export function AdvisorAttentionQueue({
  resource, page = 1, onPageChange, onSelectStudent, onRetry,
}) {
  if (!resource || resource.status === 'idle') return null;
  if (resource.status === 'loading') {
    return null; // Avoid a visually prominent empty panel during loading.
  }
  if (resource.status === 'error') {
    return <div className="guc-attention-error" role="alert">Could not load advisor priorities. <button type="button" onClick={onRetry}>Retry</button></div>;
  }
  const total = resource.meta?.total ?? 0;
  const pages = resource.meta?.totalPages ?? 1;
  if (!total) return null; // An empty priority list is not a warning or a claim that all work is done.
  return (
    <section className="guc-attention-queue" aria-labelledby="guc-attention-heading">
      <div className="guc-attention-heading">
        <div className="guc-attention-heading-copy">
          <div className="guc-attention-eyebrow"><span className="guc-attention-live-dot" /> ACTIONS FOR YOUR STUDENTS</div>
          <h2 id="guc-attention-heading">Needs your attention <span className="guc-attention-number">{total}</span></h2>
          <p>Open a student to take the next step.</p>
        </div>
        {pages > 1 && (
          <div className="guc-attention-pager" aria-label="Attention list pages">
            <button type="button" aria-label="Previous attention page" disabled={page <= 1} onClick={() => onPageChange(page - 1)}><ChevronLeft size={17} /></button>
            <span>{page} / {pages}</span>
            <button type="button" aria-label="Next attention page" disabled={page >= pages} onClick={() => onPageChange(page + 1)}><ChevronRight size={17} /></button>
          </div>
        )}
      </div>
      <div className="guc-attention-list">
        {resource.students.map((student) => (
          <button
            className="guc-attention-student" type="button" key={student.id}
            onClick={() => onSelectStudent(student.id)}
            aria-label={`Open ${student.fullName || student.studentNumber}: ${actionCopy[student.blockingStep] || 'Advisor action required'}`}
          >
            <span className="guc-attention-student-identity">
              <strong>{student.fullName || student.studentNumber}</strong>
              <small>{student.studentNumber} · {student.major || 'Major unavailable'}</small>
            </span>
            <span className="guc-attention-reason">{actionCopy[student.blockingStep] || 'Advisor action required'}</span>
            <ArrowUpRight aria-hidden="true" size={18} />
          </button>
        ))}
      </div>
    </section>
  );
}
