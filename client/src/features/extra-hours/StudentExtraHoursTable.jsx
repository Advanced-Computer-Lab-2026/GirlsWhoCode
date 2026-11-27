import { ChevronRight, CircleAlert, CircleCheck, CircleMinus, CircleX, Clock, RotateCcw } from 'lucide-react';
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

// Settlement hierarchy: action required → pending → completed; closed states stay neutral.
const statusTones = {
  'Action required': 'action', 'Payment unsuccessful': 'action',
  'Payment pending': 'pending', 'Payment under review': 'pending', 'Under review': 'pending',
  'Awaiting decision': 'pending',
  Paid: 'completed', Deferred: 'completed',
  'Not approved': 'negative',
  Cancelled: 'neutral', Refunded: 'neutral', Withdrawn: 'neutral',
};
const toneIcons = {
  action: CircleAlert, pending: Clock, completed: CircleCheck, negative: CircleX, neutral: CircleMinus,
  Refunded: RotateCcw,
};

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
      const tone = statusTones[title] ?? 'pending';
      const Icon = toneIcons[title] ?? toneIcons[tone];
      return <div className="eh-student-ledger-status-cell">
        <div className="eh-student-ledger-main">
          <strong className="eh-student-ledger-status" data-tone={tone}>
            <Icon className="eh-student-ledger-status-icon" size={14} strokeWidth={2.3} aria-hidden="true" />
            {title}
          </strong>
          <span className="eh-student-ledger-secondary">{detail}</span>
        </div>
        <ChevronRight className="eh-student-ledger-chevron" size={16} aria-hidden="true" />
      </div>;
    },
  },
];

export function StudentExtraHoursTable({ items, onOpenDetails, selectedId, emptyMessage = "No requests on this page. Your Advisor can initiate an Extra Hours request." }) {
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
      emptyMessage={emptyMessage}
      scrollLabel="Extra Hours requests table — scroll horizontally to see all columns"
    />
  </section>;
}
