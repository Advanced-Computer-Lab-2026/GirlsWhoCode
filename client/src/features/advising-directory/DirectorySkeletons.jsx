import { StudentDetailsSkeleton } from "../student-management/StudentDetails.jsx";

const headerLabels = [
  'Student ID',
  'Student',
  'Assigned advisor',
  'Major',
  'Workflow Status',
  'Updated',
];

function Line({ width = '100%', className = '' }) {
  return (
    <span
      className={`acl-skeleton-line ${className}`}
      style={{ width }}
      aria-hidden="true"
    />
  );
}

function CellContent({ index, row }) {
  switch (index) {
    case 0:
      // Student ID
      return <Line width="85px" />;

    case 1:
      // Student name + email
      return (
        <div className="acl-skeleton-stack">
          <Line
            width={['220px', '250px', '205px'][row % 3]}
          />
          <Line
            width={['270px', '290px', '240px'][row % 3]}
            className="acl-skeleton-line--secondary"
          />
        </div>
      );

    case 2:
      // Assigned advisor
      return <Line width="160px" />;

    case 3:
      // Major
      return <Line width="35px" />;

    case 4:
      // Combined Workflow Status badge
      return (
        <div className="acl-skeleton-workflow-badge">
          <Line
            width="90px"
            className="acl-skeleton-line--secondary"
          />
          <Line
            width="105px"
            className="acl-skeleton-line--secondary"
          />
        </div>
      );

    case 5:
      // Updated date
      return <Line width="145px" />;

    default:
      return <Line width="70%" />;
  }
}
export function DirectoryResultsSkeleton({
  rows = 6,
  columns = headerLabels,
  loadingLabel = 'Loading advising students',
  showPagination = true,
  requestTable = false,
}) {
  return (
    <section data-request-table-skeleton={requestTable || undefined} className="guc-directory-results acl-directory-sheet acl-directory-skeleton" role="status" aria-label={loadingLabel} aria-busy="true">
      <span className="sr-only">{loadingLabel}</span>
      <div className="acl-directory-table-scroll" aria-hidden="true">
        <table className="guc-student-table acl-skeleton-table">
          <thead><tr>{columns.map(label => <th key={label} scope="col">{label}</th>)}</tr></thead>
          <tbody>{Array.from({ length: rows }, (_, row) => (
            <tr key={row}>{columns.map((label, index) => (
              <td key={label}>{columns === headerLabels ? <CellContent index={index} row={row} /> : <Line width={['65%', '82%', '50%', '75%', '60%', '45%'][(index + row) % 6]} />}</td>
            ))}</tr>
          ))}</tbody>
        </table>
      </div>
      {showPagination && <div className="acl-skeleton-pagination" aria-hidden="true">
        <Line width="128px" /><div className="acl-skeleton-page-buttons"><Line width="36px" className="acl-skeleton-button" /><Line width="36px" className="acl-skeleton-button" /><Line width="36px" className="acl-skeleton-button" /></div>
      </div>}
    </section>
  );
}

export function AdvisingPageSkeleton({ details = false }) {
  if (details) return <StudentDetailsSkeleton />;
  return (
    <div className="advisor-directory-page guc-redesigned-directory guc-attention-page acl-page-skeleton" aria-busy="true" role="status" aria-label="Opening advising directory">
      <div className="acl-skeleton-heading" aria-hidden="true"><Line width="116px" /><Line width="295px" className="acl-skeleton-heading-title" /><Line width="440px" /></div>
      <div className="acl-skeleton-navigation" aria-hidden="true"><Line width="136px" className="acl-skeleton-pill" /><Line width="136px" className="acl-skeleton-pill" /></div>
      <div className="acl-skeleton-toolbar" aria-hidden="true"><Line width="100%" className="acl-skeleton-search" /><Line width="104px" className="acl-skeleton-button" /><Line width="88px" className="acl-skeleton-button" /></div>
      <DirectoryResultsSkeleton />
    </div>
  );
}
