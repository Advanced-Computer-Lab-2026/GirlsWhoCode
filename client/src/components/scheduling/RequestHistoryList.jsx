import { CheckCircle2 } from 'lucide-react';
import { Button } from '../ui/button.jsx';
import { weekdayLabel } from '../../lib/weekdays.js';
import { formatClassTime } from './weeklyTimetableLayout.js';

const LABELS = { PENDING:'Pending', APPROVED:'Approved', REJECTED:'Rejected', WITHDRAWN:'Withdrawn' };
const BADGES = {
  PENDING: 'bg-[color:var(--guc-schedule-warning-bg)] text-[color:var(--guc-schedule-warning-text)]',
  APPROVED:'bg-[color:var(--guc-schedule-success-bg)] text-[color:var(--guc-schedule-success-text)]',
  REJECTED:'bg-[color:var(--guc-schedule-error-bg)] text-[color:var(--guc-schedule-error-text)]',
  WITHDRAWN:'bg-[color:var(--guc-schedule-surface-muted)] text-[color:var(--guc-schedule-muted)]',
};
function readableSlot(slot){
  if(!slot) return 'Not available';
  const group = slot.groupNumber != null ? `Group ${slot.groupNumber}` : 'Assigned slot';
  const day = slot.day ? weekdayLabel(Number(slot.day)) : '';
  const start = slot.startTime ?? (Number.isFinite(slot.startMinute) ? formatClassTime(slot.startMinute) : '');
  const end = slot.endTime ?? (Number.isFinite(slot.endMinute) ? formatClassTime(slot.endMinute) : '');
  return [group,day,[start,end].filter(Boolean).join('–')].filter(Boolean).join(' · ');
}

/** A reusable request-history list. Parents own fetching, permissions and mutations.
 * The action callback is optional; read-only stakeholder views never show Withdraw.
 */
export function RequestHistoryList({ requests = [], canWithdraw, onWithdraw, withdrawalBusy = false }) {
  return (
    <div className="space-y-3">
      <p className="text-xs text-[color:var(--guc-schedule-muted)]">{requests.length} {requests.length === 1 ? 'request' : 'requests'} for the selected term</p>
      {requests.map(request => <article key={request.id} className="space-y-2 rounded-xl border border-[color:var(--guc-schedule-line)] bg-card p-4">
        <div className="flex flex-wrap items-start justify-between gap-2"><h3 className="text-sm font-semibold">{request.courseCode || 'Course'} · {String(request.componentType||'Class').toLowerCase()}</h3>
          <span data-request-status={request.status} className={`rounded-full px-2.5 py-1 text-xs font-semibold ${BADGES[request.status]||'bg-[color:var(--guc-schedule-other-bg)] text-muted-foreground'}`}>{LABELS[request.status]||request.status}</span></div>
        {request.currentSlot && <p className="text-xs text-[color:var(--guc-schedule-muted)]">Current: {readableSlot(request.currentSlot)}</p>}
        {request.preferenceNote && <p className="text-sm">Preference: {request.preferenceNote}</p>}
        {request.status==='APPROVED' && request.replacementSlot && <p className="flex gap-2 text-sm text-[color:var(--guc-schedule-success-text)]"><CheckCircle2 className="mt-0.5 size-4 shrink-0"/> Approved replacement: {readableSlot(request.replacementSlot)}</p>}
        {request.responderName && <p className="text-xs text-[color:var(--guc-schedule-muted)]">Responded by {request.responderName}</p>}
        {request.responseNote && <p className="rounded-lg bg-[color:var(--guc-schedule-surface-soft)] p-2.5 text-sm">Response: {request.responseNote}</p>}
        {request.status==='PENDING' && canWithdraw?.(request) && onWithdraw && <Button type="button" size="sm" variant="outline" disabled={withdrawalBusy} onClick={()=>onWithdraw(request.id)}>Withdraw request</Button>}
      </article>)}
    </div>
  );
}
