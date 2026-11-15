import { Pencil } from 'lucide-react';
import { Button } from '../ui/button.jsx';

const codeOf = (prerequisite) => typeof prerequisite === 'string' ? prerequisite : prerequisite.courseCode || '—';

export function CourseSummary({ course, loading, onEdit }) {
  return (
    <section className="admin-courses-summary" aria-label="Selected Course">
      <div className="admin-courses-summary-title">
        <p className="admin-courses-eyebrow">SELECTED COURSE</p>
        {loading ? <><span className="admin-courses-skeleton admin-courses-skeleton-title"/><span className="admin-courses-skeleton"/></> : course ? (
          <div className="admin-courses-summary-name">
            <h2>{course.courseCode}</h2>
            <p>{course.name}</p>
          </div>
        ) : <p className="admin-courses-muted">Select a course to view its details.</p>}
      </div>
      <dl className="admin-courses-summary-fields">
        {loading ? Array.from({ length: 5 }, (_, index) => <div className="admin-courses-summary-field" key={index}><span className="admin-courses-skeleton"/><span className="admin-courses-skeleton"/></div>) : course ? <>
          <div className="admin-courses-summary-field"><dt>Course Type</dt><dd>{course.courseType || '—'}</dd></div>
          <div className="admin-courses-summary-field"><dt>Credit Hours</dt><dd>{course.creditHours ?? '—'}</dd></div>
          <div className="admin-courses-summary-field"><dt>Offering Seasons</dt><dd>{course.offeringSeasons?.length ? course.offeringSeasons.map((s) => s.charAt(0) + s.slice(1).toLowerCase()).join(', ') : 'None'}</dd></div>
          <div className="admin-courses-summary-field"><dt>Prerequisites</dt><dd>{course.prerequisites?.length ? course.prerequisites.map(codeOf).join(', ') : 'None'}</dd></div>
          <div className="admin-courses-summary-field"><dt>Curriculum Placements</dt><dd>{course.curriculumPlacements?.length ? <ul className="admin-courses-placement-list">{course.curriculumPlacements.map((p, index) => <li key={`${p.faculty}-${p.major}-${index}`}>{p.faculty} · {p.major}{p.recommendedSemester != null ? ` · Semester ${p.recommendedSemester}` : ''}</li>)}</ul> : 'None'}</dd></div>
        </> : null}
      </dl>
      <div className="admin-courses-summary-actions"><Button type="button" onClick={onEdit} disabled={!course || loading}><Pencil className="size-4"/> Edit this course</Button></div>
    </section>
  );
}
