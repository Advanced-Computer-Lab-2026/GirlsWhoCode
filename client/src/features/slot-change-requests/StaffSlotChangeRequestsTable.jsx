import { Badge } from '../../components/ui/badge.jsx';

import {
  Table,
  TableHeader,
  TableBody,
  TableRow,
  TableHead,
  TableCell,
  TableCaption,
} from '../../components/ui/table.jsx';

const dateFormatter = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Africa/Cairo',
  dateStyle: 'medium',
  timeStyle: 'short',
});

const labels = {
  LECTURE: 'Lecture',
  TUTORIAL: 'Tutorial',
  LAB: 'Lab',
  PENDING: 'Pending',
  APPROVED: 'Approved',
  REJECTED: 'Rejected',
  WITHDRAWN: 'Withdrawn',
};

function formatDate(value) {
  if (!value) return 'Unavailable';

  const date = new Date(value);

  return Number.isNaN(date.getTime())
    ? 'Unavailable'
    : dateFormatter.format(date);
}

export function StaffSlotChangeRequestsTable({ requests }) {
  return (
    <Table>
      <TableCaption className="pb-4">
        Submission times are displayed in Cairo time.
      </TableCaption>

      <TableHeader>
        <TableRow>
          <TableHead scope="col">Student</TableHead>
          <TableHead scope="col">Advisor</TableHead>
          <TableHead scope="col">Course</TableHead>
          <TableHead scope="col">Component</TableHead>
          <TableHead scope="col">Status</TableHead>
          <TableHead scope="col">Submitted</TableHead>
        </TableRow>
      </TableHeader>

      <TableBody>
        {requests.map((request) => (
          <TableRow key={request.id}>
            <TableCell>
              <p className="font-medium">
                {request.studentName ?? 'Name unavailable'}
              </p>

              <p className="text-muted-foreground">
                {request.studentNumber}
              </p>
            </TableCell>

            <TableCell>
              {request.advisorName ?? 'Unassigned'}
            </TableCell>

            <TableCell>
              <p className="font-medium">
                {request.courseCode ?? 'Code unavailable'}
              </p>

              <p className="max-w-xs whitespace-normal text-muted-foreground">
                {request.courseName ?? 'Name unavailable'}
              </p>
            </TableCell>

            <TableCell>
              {labels[request.componentType] ??
                request.componentType}
            </TableCell>

            <TableCell>
              <Badge variant="outline">
                {labels[request.status] ?? request.status}
              </Badge>
            </TableCell>

            <TableCell>
              {formatDate(request.submittedAt)}
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}