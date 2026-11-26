import { accountStatusColumn, studentDirectoryColumnMetadata } from './StudentDirectoryTable.jsx';

// Use the real directory column keys/labels and table DOM while student data loads.
// This keeps widths, header, row density and status placement consistent.
function Line({ width = '70%', secondary = false }) {
  return <span className={`acl-skeleton-line${secondary ? ' acl-skeleton-line--secondary' : ''}`} style={{ width }} />;
}

function Placeholder({ column, row }) {
  switch (column) {
    case 'studentNumber':
      return <Line width="58px" />;
    case 'fullName':
      return (
        <div className="guc-directory-student-identity acl-student-directory-skeleton-identity">
          <Line width={['72%', '80%', '66%'][row % 3]} />
          <Line width={['86%', '90%', '78%'][row % 3]} secondary />
        </div>
      );
    case 'studentType':
      return <Line width="65px" />;
    case 'major':
      return <Line width="27px" />;
    case 'assignedAdvisor':
      return <Line width="78%" />;
    case 'workflowStatus':
      return (
        <div className="acl-workflow-badge acl-student-directory-skeleton-workflow">
          <Line width="74%" />
          <Line width="90%" secondary />
        </div>
      );
    case 'accountStatus':
      return <Line width="72px" />;
    case 'workflowLastUpdatedAt':
      return <Line width="92%" />;
    default:
      return <Line />;
  }
}

export function StudentDirectorySkeleton({ rows = 6, showAccountStatus = false }) {
  const columns = showAccountStatus ? [...studentDirectoryColumnMetadata, accountStatusColumn] : studentDirectoryColumnMetadata;
  return (
    <div className="acl-admin-student-directory-table acl-student-directory-skeleton" role="status" aria-label="Loading students" aria-busy="true">
      <span className="sr-only">Loading students</span>
      <div className="guc-shared-table acl-admin-student-table acl-compact-student-directory">
        <div className="guc-reference-students-table">
          <div className="guc-reference-table-scroll" aria-hidden="true">
            <table className="guc-student-table">
              <thead>
                <tr>{columns.map(({ key, label }) => (
                  <th key={key} scope="col" className="guc-student-table-column" data-column={key}>{label}</th>
                ))}</tr>
              </thead>
              <tbody>{Array.from({ length: rows }, (_, row) => (
                <tr key={row}>{columns.map(({ key }) => (
                  <td key={key} className="guc-student-table-cell" data-column={key}>
                    <Placeholder column={key} row={row} />
                  </td>
                ))}</tr>
              ))}</tbody>
            </table>
          </div>
        </div>
      </div>
      <div className="guc-advisor-pagination acl-student-directory-skeleton-pagination" aria-hidden="true">
        <Line width="155px" />
        <div className="guc-advisor-pagination-controls">
          {Array.from({ length: 5 }, (_, index) => <Line key={index} width="34px" />)}
        </div>
      </div>
    </div>
  );
}
