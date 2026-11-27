import '../../MaiAdvisor.css';
import { useState } from 'react';
import { Button } from '../../components/ui/button.jsx';
import ContextNotePopover from '../../components/shared/ContextNotePopover.jsx';
import { SlotComparisonSkeleton } from './StaffSlotChangeSkeleton.jsx';
import {
  Clock,
  MapPin,
  Users,
  AlertTriangle,
  CheckCircle2,
  Calendar,
  Circle,
  Lock,
} from 'lucide-react';
import {
  StaffSlotChangeDecisionForm,
} from './StaffSlotChangeDecisionForm.jsx';
import { weekdayLabel } from '../../lib/weekdays.js';
import {
  useStaffSlotChangeComparison,
} from './useStaffSlotChangeComparison.js';

const components = {
  LECTURE: 'Lecture',
  TUTORIAL: 'Tutorial',
  LAB: 'Lab',
};

export function StaffSlotChangeComparison({
  requestId,
  request,
  onDecided,
  onPendingChange,
  onReloadRequest,
  decisionPending = false,
}) {
  const {
    status,
    data,
    error,
    refresh,
  } = useStaffSlotChangeComparison(requestId);

  const [decisionView, setDecisionView] = useState(null);
  const [selectedSlotId, setSelectedSlotId] = useState('');
  const [alternativeIndex, setAlternativeIndex] = useState(0);

  const loading = status === 'loading';

  const alternatives = data?.alternatives ?? [];
  const activeIndex = Math.min(alternativeIndex, Math.max(0, alternatives.length - 1));
  const selectionDisabled = decisionPending || !request?.updatedAt || data?.requestStatus !== 'PENDING' || data?.scheduleState !== 'READY_FOR_STUDENT_REVIEW';

  return (
    <div
      aria-label="Current and alternative slot comparison"
      aria-busy={loading}
      className="mai-slot-comparison"
    >
      <div hidden={Boolean(decisionView)}>
      <div className="mai-slot-compare-heading">
        <h3>Compare assignments</h3>
      </div>

      {loading && (
        <SlotComparisonSkeleton />
      )}

      {status === 'error' && (
        <div className="space-y-2 p-3 rounded-xl bg-red-50 text-xs text-red-700">
          <p role="alert">{error}</p>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={refresh}
            disabled={decisionPending}
          >
            Try again
          </Button>
        </div>
      )}

      {status === 'success' && data && (
        <>
          {/* Offering status alerts if any */}
          {!data.isPublished && (
            <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-800 flex items-center gap-2">
              <AlertTriangle className="size-4 text-amber-600 shrink-0" />
              <span>
                This course offering is unpublished. Its groups are currently unavailable for student transfer.
              </span>
            </div>
          )}

          {!data.requestSlotStillAssigned && (
            <div className="p-3 rounded-lg bg-slate-100 border border-slate-200 text-xs text-slate-700">
              Note: The original requested slot is no longer assigned to this student. Showing the student's current assignment below.
            </div>
          )}

          <div className="mai-slot-grid">
            <div className="mai-slot-column">
              <span className="mai-slot-column-label">Current assignment</span>
              <div className="mai-slot-current">
                <div className="mai-slot-card-heading"><strong>Group {data.currentGroup?.groupNumber ?? '—'}</strong><span className="mai-slot-status">Current</span></div>
                <div className="mai-slot-meetings">
                  {data.currentGroup?.slots?.length ? data.currentGroup.slots.map(slot => (
                    <div className="mai-slot-meeting" key={slot.slotId}>
                      <MeetingDetails slot={slot} />
                      <div className="mai-slot-capacity"><Users size={15} />{slot.remainingCapacity} / {slot.maximumCapacity} seats available</div>
                    </div>
                  )) : <p>No meeting slots found for current group.</p>}
                </div>
              </div>
            </div>
            <div className="mai-slot-column">
              <span className="mai-slot-column-label">Alternative assignment</span>
              {alternatives.length === 0 ? <div className="mai-slot-alternative">No alternative groups exist for this component in the selected offering.</div> : alternatives.slice(activeIndex, activeIndex + 1).map(group => (
                <div key={group.groupNumber} className="mai-slot-alternative" data-available={group.isAvailable} data-clash={group.hasClash} data-multiple={group.slots.length > 1}>
                  <div className="mai-slot-card-heading">
                    <strong>Group {group.groupNumber}</strong>
                    {group.slots.length > 1 ? <span className="mai-slot-status">{group.slots.length} meetings</span> : group.isAvailable && request?.status === 'PENDING' && group.slots[0] ? <SlotSelect slot={group.slots[0]} selected={selectedSlotId} onSelect={setSelectedSlotId} disabled={selectionDisabled} /> : !group.isAvailable ? <Lock size={16} /> : null}
                  </div>
                  <div className="mai-slot-meetings">
                    {group.slots.map(slot => (
                      <div key={slot.slotId} className="mai-slot-meeting" data-selected={group.slots.length > 1 && selectedSlotId === slot.slotId && group.isAvailable}>
                        <div className="mai-slot-meeting-heading">
                          <MeetingDetails slot={slot} compact={group.slots.length > 1} />
                          {group.slots.length > 1 && group.isAvailable && request?.status === 'PENDING' && <SlotSelect slot={slot} selected={selectedSlotId} onSelect={setSelectedSlotId} disabled={selectionDisabled} />}
                        </div>
                        {group.slots.length > 1 && <div className="mai-slot-capacity"><Users size={15} />{slot.remainingCapacity} seats available</div>}
                      </div>
                    ))}
                  </div>
                  <div className="mai-slot-footer">
                    <div className="mai-slot-capacity" data-positive={group.remainingCapacity > 0}><Users size={15} />{group.remainingCapacity} seats available{group.slots.length > 1 ? ' across group' : ''}</div>
                    {group.hasClash ? <div className="mai-slot-conflict"><AlertTriangle size={15} /><span>Timetable clash</span><ContextNotePopover title="Timetable conflict" label={`View timetable conflicts for group ${group.groupNumber}`} content={<div className="mai-slot-conflict-list">{group.clashes.map((clash, i) => <div key={`${clash.slotId}-${clash.conflictingSlotId}-${i}`}><strong>{clash.courseCode ?? 'Course'}</strong> · {weekdayLabel(clash.day)} {clash.startTime}–{clash.endTime}{clash.courseName && <div>{clash.courseName}</div>}</div>)}</div>} /></div> : <div className="mai-slot-capacity" data-positive="true"><CheckCircle2 size={15} />No timetable clashes</div>}
                    {!group.isAvailable && !group.hasClash && <div className="mai-slot-conflict"><Lock size={15} />{group.isFull ? 'Group is full' : 'Unavailable'}</div>}
                    {group.slots.length > 1 && <small className="mai-slot-status">Approval replaces all meetings in this group.</small>}
                  </div>
                </div>
              ))}
            </div>
          </div>
          {alternatives.length > 0 && <nav className="mai-slot-navigation" aria-label="Browse alternatives">
            <Button variant="outline" size="sm" type="button" disabled={activeIndex === 0} onClick={() => setAlternativeIndex(activeIndex - 1)}>‹</Button>
            {alternatives.map((group, i) => <button key={group.groupNumber} type="button" className="mai-slot-dot" data-available={group.isAvailable} data-active={i === activeIndex} aria-label={`View group ${group.groupNumber}`} aria-current={i === activeIndex ? 'true' : undefined} onClick={() => setAlternativeIndex(i)} />)}
            <Button variant="outline" size="sm" type="button" disabled={activeIndex === alternatives.length - 1} onClick={() => setAlternativeIndex(activeIndex + 1)}>›</Button>
            <span>{activeIndex + 1} / {alternatives.length}</span>
          </nav>}
        </>
      )}

      </div>

      {/* ── 3. DECISION FORM (ONLY SHOWN FOR PENDING REQUESTS) ── */}
      {request?.status === 'PENDING' && (
        <StaffSlotChangeDecisionForm
          decisionView={decisionView}
          onDecisionViewChange={setDecisionView}
          request={request}
          comparison={status === 'success' ? data : null}
          comparisonLoading={loading}
          selectedSlotId={selectedSlotId}
          onSelectSlotId={setSelectedSlotId}
          onDecided={onDecided}
          onPendingChange={onPendingChange}
          onReloadRequest={onReloadRequest}
        />
      )}
    </div>
  );
}

function MeetingDetails({ slot, compact = false }) {
  return <div className="mai-slot-meeting-details" data-compact={compact}>
    <div><Calendar size={15} /><strong>{weekdayLabel(slot.day)}</strong></div>
    <div><Clock size={15} />{slot.startTime}–{slot.endTime}</div>
    <div><MapPin size={15} />{slot.room}</div>
  </div>;
}
function SlotSelect({ slot, selected, onSelect, disabled }) {
  const active = selected === slot.slotId;
  return <button type="button" className="mai-slot-select-control" aria-pressed={active} disabled={disabled} onClick={() => onSelect(slot.slotId)}>
    {active ? 'Selected' : 'Select slot'}{active ? <CheckCircle2 size={20} /> : <Circle size={20} />}
  </button>;
}
