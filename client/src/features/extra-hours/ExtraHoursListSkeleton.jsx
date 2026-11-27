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
