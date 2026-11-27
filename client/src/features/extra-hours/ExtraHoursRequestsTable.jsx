import { CoordinatorExtraHoursTable } from './CoordinatorExtraHoursTable.jsx';
import { Eye } from 'lucide-react';
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '../../components/ui/table.jsx';
import { RequestBadge, RequestLink } from './ExtraHoursUI.jsx';
import { cairoDate, displayStatus } from './presentation.js';

const columns = ['Student ID', 'Student', 'Requesting Advisor', 'Extra hours', 'Total (EGP)', 'Coordinator decision', 'Request status', 'Settlement option', 'Settlement status', 'Submitted', 'Action'];
// All eleven columns share one table and total exactly 100% of its width.
const columnWidths = [8, 13, 11, 5, 7, 9, 9, 10, 10, 9, 9];
const emptyRows = [];
const placeholderRows = Array.from({ length: 5 }, (_, index) => ({ id: `loading-${index}` }));
const amountFormatter = new Intl.NumberFormat('en-EG', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const formatAmount = value => value == null ? 'â€”' : amountFormatter.format(value / 100);

export function ExtraHoursRequestsTable({ rows = emptyRows, role, loading = false, onChanged }) {
  if (role === 'coordinator' || role === 'advisor') return <CoordinatorExtraHoursTable rows={rows} role={role} loading={loading} onChanged={onChanged} />;
  const visibleRows = loading ? placeholderRows : rows;
  return (
    <Table className="guc-student-table eh-list-table" aria-label="Extra-hours requests">
      <colgroup>{columnWidths.map((width, index) => <col key={columns[index]} style={{ width: `${width}%` }} />)}</colgroup>
      <TableHeader>
        <TableRow>{columns.map(label => <TableHead key={label} scope="col">{label}</TableHead>)}</TableRow>
      </TableHeader>
      <TableBody>
        {visibleRows.map(item => (
          <TableRow key={item.id}>
            {loading ? columns.map(label => (
              <TableCell key={label}><span className="acl-skeleton-line eh-list-skeleton-line" /></TableCell>
            )) : <>
              <TableCell>{item.studentNumber ?? 'Unavailable'}</TableCell>
              <TableCell><span className="guc-reference-student-name">{item.studentName ?? 'Student'}</span></TableCell>
              <TableCell>{item.requestingAdvisor?.name ?? 'Advisor unavailable'}</TableCell>
              <TableCell className="eh-list-number">{item.requestedHours}</TableCell>
              <TableCell className="eh-list-number">{formatAmount(item.totalAmountPiasters)}</TableCell>
              <TableCell><RequestBadge value={item.coordinatorDecision} /></TableCell>
              <TableCell><RequestBadge value={item.requestStatus} /></TableCell>
              <TableCell>{displayStatus(item.settlementOption)}</TableCell>
              <TableCell><RequestBadge value={item.settlementStatus} /></TableCell>
              <TableCell className="eh-list-date">{cairoDate(item.submittedAt)}</TableCell>
              <TableCell className="eh-list-action-cell">
                <RequestLink className="guc-student-view-button eh-view-details" to={`/${role}/extra-hours/${item.id}`} aria-label={`View request for ${item.studentName ?? item.studentNumber}`}>
                  <Eye size={15} aria-hidden="true" /><span>View details</span>
                </RequestLink>
              </TableCell>
            </>}
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
