import { useEffect, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { Button } from '../../components/ui/button.jsx';
import { Link } from 'react-router-dom';
import { StudentTimetable } from './StudentTimetable.jsx';
import { SlotChangeRequestsPanel } from './SlotChangeRequestsPanel.jsx';
import { WeeklyTimetableSkeleton } from '../../components/scheduling/WeeklyTimetableSkeleton.jsx';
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
    return <div className="space-y-3"><WeeklyTimetableSkeleton /><div className="flex justify-end">{requestControl}</div></div>;
  }
  if (scheduleState.status==='error' && scheduleState.failureKind==='error') {
    return <div className="space-y-3"><div className="space-y-4 rounded-2xl border border-[color:var(--guc-schedule-error-border)] bg-card p-7">
      <p role="alert" className="text-sm text-[color:var(--guc-schedule-error-text)]">{scheduleState.error}</p>
      {/sign in again/i.test(scheduleState.error ?? '') ? <Link to="/login" className="inline-flex rounded-lg border border-[color:var(--guc-schedule-line)] px-4 py-2 text-sm font-semibold">Sign in again</Link> :
        <Button type="button" variant="outline" onClick={onRetry}><RefreshCw className="size-4"/> Try again</Button>}
    </div><div className="flex justify-end">{requestControl}</div></div>;
  }
  if (visible) {
    return <StudentTimetable schedule={value} requestControl={requestControl} onSelectClass={setSelectedClass} onRetry={onRetry}/>;
  }
  const hiddenDraft = scheduleState.failureKind==='unavailable' || state==='DRAFT' || state==='REOPENED';
  return <ScheduleWaitingState unavailable={hiddenDraft} footer={requestControl} />;
}
