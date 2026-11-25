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
  const columns = role === 'coordinator' ? coordinatorColumns : generalColumns;
  return (
    <DirectoryResultsSkeleton
      requestTable={role === 'coordinator'}
      rows={6}
      columns={columns}
      loadingLabel="Loading extra-hours requests"
      showPagination={false}
    />
  );
}

export default ExtraHoursListSkeleton;
