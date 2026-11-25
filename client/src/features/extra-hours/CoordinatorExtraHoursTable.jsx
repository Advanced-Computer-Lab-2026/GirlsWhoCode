import { Link, useNavigate } from 'react-router-dom';
import { ArrowUpRight } from 'lucide-react';
import TableWithoutCheckboxes from '../../components/advising/TableWithoutCheckboxes.jsx';
import RequestStatusBadge from '../../components/shared/RequestStatusBadge.jsx';
import { cairoDate, displayStatus } from './presentation.js';
import './coordinator-extra-hours.css';

const columns = openRequest => [
  { key: 'studentName', label: 'Student', render: item => <><Link className="ceh-student-link" onClick={event => { if (!event.ctrlKey && !event.metaKey && !event.shiftKey && !event.altKey) { event.preventDefault(); openRequest(item); } }} to={`/coordinator/extra-hours/${item.id}`} aria-label={`Review extra-hours request for ${item.studentName ?? item.studentNumber}`}>
    {item.studentName ?? 'Student'}<ArrowUpRight size={14} aria-hidden="true" />
  </Link></> },
  { key: 'requestedHours', label: 'Extra hours', render: item => <strong>{item.requestedHours} {item.requestedHours === 1 ? 'hour' : 'hours'}</strong> },
  { key: 'advisorName', label: 'Advisor', render: item => item.requestingAdvisor?.name ?? 'Advisor unavailable' },
  { key: 'status', label: 'Request / decision', render: item => item.requestStatus && item.requestStatus !== 'submitted'
    ? <><RequestStatusBadge value={item.requestStatus.toUpperCase()} /><span className="ceh-secondary">Coordinator decision: {displayStatus(item.coordinatorDecision)}</span></>
    : <RequestStatusBadge value={item.coordinatorDecision?.toUpperCase()} /> },
  { key: 'settlementStatus', label: 'Settlement', render: item => displayStatus(item.settlementStatus) },
  { key: 'submittedAt', label: 'Submitted (Cairo)', render: item => <time dateTime={item.submittedAt}>{cairoDate(item.submittedAt)}</time> },
];
const placeholders = Array.from({ length: 5 }, (_, index) => ({ id: `loading-${index}` }));

export function CoordinatorExtraHoursTable({ rows, loading }) {
  const navigate = useNavigate();
  function openRequest(item) {
    navigate(`/coordinator/extra-hours/${item.id}`);
  }
  const tableColumns = columns(openRequest);
  return <TableWithoutCheckboxes
    className="coordinator-extra-hours-table"
    columns={loading ? tableColumns.map(column => ({ ...column, render: () => <span className="acl-skeleton-line eh-list-skeleton-line" /> })) : tableColumns}
    rows={loading ? placeholders : rows}
    scrollLabel="Extra-hours requests"
    onRowClick={loading ? undefined : openRequest}
    getRowLabel={item => `Review extra-hours request for ${item.studentName ?? item.studentNumber}`}
  />;
}
