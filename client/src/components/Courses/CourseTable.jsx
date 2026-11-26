import { ChevronLeft, ChevronRight } from 'lucide-react';
import { TableDeleteButton } from '../shared/TableDeleteButton.jsx';
import SelectableDataTable from '../shared/SelectableDataTable.jsx';

const columns = [
  { key: 'code', label: 'Course Code', render: (course) => course.courseCode },
  { key: 'name', label: 'Course Name', render: (course) => course.name },
  { key: 'type', label: 'Type', render: (course) => <span className={`admin-courses-type admin-courses-type--${course.courseType?.toLowerCase()}`}>{course.courseType}</span> },
  { key: 'credits', label: 'Credit Hours', render: (course) => course.creditHours },
];

export function CourseTable({ courses = [], loading, error, page, totalPages, total, pageSize = 7, selectedId, onSelectCourse, onPageChange, onRetry, onDeleteCourse, deleting = false }) {
  const tableColumns = [...columns, { key: 'actions', label: 'Actions', render: (course) => <TableDeleteButton label={`Delete course ${course.courseCode}`} disabled={deleting || !onDeleteCourse} onDelete={() => onDeleteCourse(course)} /> }];
  const start = (page - 1) * pageSize + 1;
  const end = Math.min(page * pageSize, total ?? courses.length);
  const pages = Array.from({ length: Math.min(totalPages, 5) }, (_, index) => {
    const first = Math.max(1, Math.min(page - 2, totalPages - 4));
    return first + index;
  });
  return (
    <section className="admin-courses-directory" aria-label="All Courses">
      <div className="admin-courses-list-heading">
        <h2>All Courses</h2>
        <p>Select a row to review course information in the card beside the table.</p>
      </div>
      {error ? <div role="alert" className="admin-courses-inline-error">{error} <button type="button" onClick={onRetry}>Retry</button></div> : (
        <div className="admin-courses-table-scroll" role="region" aria-label="Courses catalogue" tabIndex={0}>
          {loading ? (
            <table className="admin-courses-table" aria-label="Loading course catalogue">
              <thead><tr>{tableColumns.map((column) => <th key={column.key}>{column.label}</th>)}</tr></thead>
              <tbody>{Array.from({ length: 7 }, (_, index) => <tr key={index}>{tableColumns.map((column) => <td key={column.key}><span className="admin-courses-skeleton" /></td>)}</tr>)}</tbody>
            </table>
          ) : courses.length ? (
            <SelectableDataTable
              columns={tableColumns}
              rows={courses}
              getRowId={(course) => course._id}
              selectedId={selectedId}
              onSelectRow={onSelectCourse}
              getRowLabel={(course) => `Select ${course.courseCode}`}
              tableClassName="admin-courses-table"
              rowClassName="admin-courses-table-row"
              primaryButtonClassName="admin-courses-row-select"
              caption="Courses catalogue. Select a course code to view details."
            />
          ) : <p className="admin-courses-empty">No courses found.</p>}
        </div>
      )}
      <div className="admin-courses-pagination">
        <span>{loading ? 'Loading courses…' : total ? `Showing ${start}–${end} of ${total} courses` : 'No courses to display'}</span>
        <div className="admin-courses-pagination-controls" aria-label="Course pages">
          <button type="button" aria-label="Previous page" disabled={loading || page <= 1} onClick={() => onPageChange(page - 1)}><ChevronLeft size={16}/></button>
          {pages.map((number) => <button key={number} type="button" aria-label={`Page ${number}`} aria-current={number === page ? 'page' : undefined} className={page === number ? 'is-current' : ''} disabled={loading} onClick={() => onPageChange(number)}>{number}</button>)}
          <button type="button" aria-label="Next page" disabled={loading || page >= totalPages} onClick={() => onPageChange(page + 1)}><ChevronRight size={16}/></button>
        </div>
      </div>
    </section>
  );
}
