import { useEffect, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { Button } from '../../components/ui/button.jsx';
import { Link } from 'react-router-dom';
import { StudentTimetable } from './StudentTimetable.jsx';
import { SlotChangeRequestsPanel } from './SlotChangeRequestsPanel.jsx';
import { ScheduleWaitingState } from '../../components/scheduling/ScheduleWaitingState.jsx';

/** Keep the student-facing empty / review / processed states separate from staff's editor. */
export function AdvisingStudentScheduleContent({ termId, scheduleState, advisingDeadline, onRetry }) {
  const [selectedClass,setSelectedClass] = useState(null);
  useEffect(() => setSelectedClass(null),[termId]);

  const value = scheduleState.status === 'success' ? scheduleState.value : null;
  const state = value?.state;
  const visible = Boolean(value && (state === 'READY_FOR_STUDENT_REVIEW' || state === 'PROCESSED'));
  const requestControl = termId ? <SlotChangeRequestsPanel key={termId} termId={termId} schedule={value}
    advisingDeadline={advisingDeadline} selectedClass={selectedClass} onCloseClass={()=>setSelectedClass(null)} /> : null;

  if (scheduleState.status==='loading' || scheduleState.status==='idle') {
    return <div className="space-y-3"><div role="status" aria-live="polite" className="flex items-center gap-4 rounded-2xl border border-[#dce5ef] bg-white p-6 text-sm text-[#536a80]"><span className="size-5 shrink-0 animate-spin rounded-full border-2 border-[#d5e0ea] border-t-[#395f7f]" aria-hidden="true"/><span><strong className="block text-sm text-[#274461]">Loading schedule…</strong>Retrieving classes for the selected academic term…</span></div><div className="flex justify-end">{requestControl}</div></div>;
  }
  if (scheduleState.status==='error' && scheduleState.failureKind==='error') {
    return <div className="space-y-3"><div className="space-y-4 rounded-2xl border border-red-200 bg-white p-7">
      <p role="alert" className="text-sm text-red-700">{scheduleState.error}</p>
      {/sign in again/i.test(scheduleState.error ?? '') ? <Link to="/login" className="inline-flex rounded-lg border border-[#dce5ef] px-4 py-2 text-sm font-semibold">Sign in again</Link> :
        <Button type="button" variant="outline" onClick={onRetry}><RefreshCw className="size-4"/> Try again</Button>}
    </div><div className="flex justify-end">{requestControl}</div></div>;
  }
  if (visible) {
    return <StudentTimetable schedule={value} requestControl={requestControl} onSelectClass={setSelectedClass} onRetry={onRetry}/>;
  }
  const hiddenDraft = scheduleState.failureKind==='unavailable' || state==='DRAFT' || state==='REOPENED';
  return <ScheduleWaitingState unavailable={hiddenDraft} footer={requestControl} />;
}
