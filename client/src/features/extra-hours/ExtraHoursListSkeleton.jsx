import MatchedTableSkeleton from '../../components/shared/MatchedTableSkeleton.jsx';
import { DirectoryResultsSkeleton } from '../advising-directory/DirectorySkeletons.jsx';

const coordinatorColumns = [
  'Student',
  'Extra hours',
  'Advisor',
  'Request / decision',
  'Settlement',
  'Submitted (Cairo)',
];

const generalColumns = [
  'Student ID',
  'Student',
  'Requesting Advisor',
  'Extra hours',
  'Total (EGP)',
  'Coordinator decision',
  'Request status',
  'Settlement option',
  'Settlement status',
  'Submitted',
  'Action',
];

export function ExtraHoursListSkeleton({ role }) {
  if (role === 'coordinator') {
    const keys = ['studentName', 'requestedHours', 'advisorName', 'status', 'settlementStatus', 'submittedAt'];
    return <MatchedTableSkeleton embedded rows={10} showPagination={false}
      tableClassName="coordinator-extra-hours-table"
      columns={coordinatorColumns.map((label, i) => ({ key: keys[i], label, skeletonWidth: '70%', skeletonPill: i === 3 }))}
      loadingLabel="Loading extra-hours requests" />;
  }
  const isCompactTable = role === 'coordinator' || role === 'advisor';
  const columns = isCompactTable ? coordinatorColumns : generalColumns;
  return (
    <DirectoryResultsSkeleton
      requestTable={isCompactTable}
      rows={isCompactTable ? 10 : 20}
      columns={columns}
      loadingLabel="Loading extra-hours requests"
      showPagination={false}
    />
  );
}

export default ExtraHoursListSkeleton;
