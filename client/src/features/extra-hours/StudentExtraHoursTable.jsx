import TableWithoutCheckboxes from '../../components/advising/TableWithoutCheckboxes.jsx';
import { cairoDate } from './presentation.js';
import { studentCost, studentTerm } from './studentPresentation.js';

const asText = value => typeof value === 'string' ? value : '';

function headline(item) {
  if (item.paymentReviewRequired) return ['Payment under review', 'Do not attempt another payment'];
  if (item.requestStatus === 'CANCELLED') return ['Cancelled', item.settlementStatus === 'REFUNDED' ? 'Payment refunded' : 'No payment action available'];
  if (item.requestStatus === 'WITHDRAWN') return ['Withdrawn', 'No payment action available'];
  if (item.coordinatorDecision === 'REJECTED') return ['Not approved', 'Coordinator rejected request'];
  if (item.coordinatorDecision === 'PENDING') return ['Awaiting decision', 'Coordinator review pending'];
  switch (item.settlementStatus) {
    case 'AWAITING_PAYMENT_CHOICE': return ['Action required', 'Choose payment timing'];
    case 'PAYMENT_PENDING': return ['Payment pending', item.paymentChoice === 'PAY_LATER' ? 'Review installment' : 'Review Pay Now payment'];
    case 'PAID': return ['Paid', 'Payment recorded'];
    case 'DEFERRED_TO_NEXT_INSTALLMENT': return ['Deferred', 'Added to next installment'];
    case 'REFUNDED': return ['Refunded', 'No payment action available'];
    case 'FAILED': return ['Payment unsuccessful', 'Review recorded outcome'];
    default: return ['Under review', 'View request details'];
  }
}

export const studentExtraHoursColumns = [
  {
    key: 'request', label: 'Request / courses',
    render: item => {
      const codes = (item.courses ?? []).map(course => asText(course.code)).filter(Boolean);
      return <div className="eh-student-ledger-main">
        <strong className="eh-student-ledger-link">{codes.length ? codes.join(', ') : 'Extra Hours request'}</strong>
        <span className="eh-student-ledger-secondary">{studentTerm(item.term)} · {item.requestedHours} {item.requestedHours === 1 ? 'hour' : 'hours'}</span>
      </div>;
    },
  },
  { key: 'submitted', label: 'Submitted (Cairo)', render: item => item.submittedAt ? cairoDate(item.submittedAt) : 'Unavailable' },
  { key: 'amount', label: 'Approved total', render: item => <span className="eh-student-ledger-money">{studentCost(item.approvedAmount)}</span> },
  {
    key: 'outcome', label: 'Current status',
    render: item => {
      const [title, detail] = headline(item);
      const badgeStatus = { 'Awaiting decision': 'PENDING', 'Not approved': 'REJECTED', Withdrawn: 'WITHDRAWN' }[title];
      return <div className="eh-student-ledger-main"><strong data-request-status={badgeStatus} className={badgeStatus ? 'inline-flex w-fit rounded-full px-2.5 py-1 text-xs font-semibold' : undefined}>{title}</strong><span className="eh-student-ledger-secondary">{detail}</span></div>;
    },
  },
];

export function StudentExtraHoursTable({ items, onOpenDetails, selectedId }) {
  return <section className="eh-student-ledger acl-directory-table-scroll" aria-label="My Extra Hours requests">
    <TableWithoutCheckboxes
      className="eh-student-ledger-table"
      columns={studentExtraHoursColumns}
      rows={items}
      getRowId={item => item.requestId}
      onRowClick={item => onOpenDetails(item.requestId)}
      getRowLabel={item => {
        const codes = (item.courses ?? []).map(course => asText(course.code)).filter(Boolean);
        const [status] = headline(item);
        return `Open Extra Hours request for ${codes.join(', ') || studentTerm(item.term)}; ${status}`;
      }}
      getRowClassName={item => selectedId === item.requestId ? 'eh-student-ledger-selected' : ''}
      emptyMessage="No requests on this page. Your Advisor can initiate an Extra Hours request."
      scrollLabel="Extra Hours requests table — scroll horizontally to see all columns"
    />
  </section>;
}
