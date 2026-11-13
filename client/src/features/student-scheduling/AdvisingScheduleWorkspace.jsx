import { Link } from 'react-router-dom';
import { Printer, RefreshCw } from 'lucide-react';
import { Button } from '../../components/ui/button.jsx';
import { AcademicTermSelector } from '../../components/scheduling/AcademicTermSelector.jsx';
import { ScheduleHeader } from '../../components/scheduling/ScheduleHeader.jsx';
import { ScheduleStatusIndicator } from '../../components/scheduling/ScheduleStatusIndicator.jsx';
import { CalendarSyncPanel } from './CalendarSyncPanel.jsx';
import { AdvisingStudentScheduleContent } from './AdvisingStudentScheduleContent.jsx';

/** Advising Student composition only: API loading and role guard stay in StudentSchedulePage. */
export function AdvisingScheduleWorkspace({ profile, visibleSchedule, terms, termsStatus, termsError,
  selectedTermId, onTermChange, retryTerms, onRetry, callbackResult }) {
  const loaded = visibleSchedule.status === 'success' ? visibleSchedule.value : null;
  const state = loaded?.state;
  const processed = state === 'PROCESSED';
  const reviewReady = state === 'READY_FOR_STUDENT_REVIEW';
  const waiting = visibleSchedule.failureKind === 'unavailable' || state === 'DRAFT' || state === 'REOPENED';
  const term = terms.find(item => String(item._id) === selectedTermId);
  const deadline = term?.advisingDeadline;
  const deadlineLabel = deadline ? String(deadline).slice(0,10) : '';
  const termName = term ? `${term.academicYear} · ${term.season}` : 'Academic term';

  return <main className="acl-student-schedule-print mx-auto w-full max-w-[1600px] space-y-5 px-4 pb-8 pt-5 text-[#243d59] sm:px-6 lg:px-8">
    {processed && <div className="acl-student-schedule-print-summary hidden print:block" aria-label="Printed schedule information">
      <h1 className="text-2xl font-bold">University weekly schedule</h1>
      <p className="mt-1 text-sm">{profile?.fullName || 'Student'}{profile?.studentNumber ? ` · Student ID ${profile.studentNumber}` : ''}</p>
      <p className="mt-1 text-sm">{termName} · Processed schedule · Times in Africa/Cairo</p>
    </div>}
    <ScheduleHeader
      context={<>
        <AcademicTermSelector terms={terms} value={selectedTermId} onChange={onTermChange} disabled={termsStatus !== 'success'} />
        <ScheduleStatusIndicator state={state} waiting={waiting} loading={visibleSchedule.status === 'loading'} />
        {processed && <span className="text-xs text-[#536a80]">Finalized for this term</span>}
        {reviewReady && <span className="text-xs text-[#536a80]">{deadlineLabel ? `Request changes by ${deadlineLabel}` : 'Review your classes before processing'}</span>}
      </>}
      actions={<>
        <Button type="button" variant="outline" disabled={!processed} onClick={() => window.print()} className="h-11 gap-2 rounded-xl border-[#d6e1eb] bg-white text-[#304d69]"><Printer className="size-4"/> Print schedule</Button>
        <CalendarSyncPanel variant="header" termId={selectedTermId} schedule={loaded} callbackResult={callbackResult}/>
      </>}
    />
    {termsStatus==='loading' && <p role="status" className="text-sm text-[#536a80]">Loading academic terms…</p>}
    {termsStatus==='error' && <section className="flex flex-wrap items-center gap-3 rounded-xl border border-red-200 bg-white p-4">
      <p role="alert" className="flex-1 text-sm text-red-700">{termsError}</p>
      <Button type="button" variant="outline" onClick={retryTerms}><RefreshCw className="size-4"/> Retry terms</Button>
      {termsError.includes('Sign in') && <Link to="/login" className="text-sm font-semibold underline">Sign in again</Link>}
    </section>}
    {termsStatus==='success' && !terms.length && <p className="text-sm text-[#536a80]">No academic terms are available yet.</p>}
    {selectedTermId && <AdvisingStudentScheduleContent key={selectedTermId} termId={selectedTermId} scheduleState={visibleSchedule} advisingDeadline={deadline} onRetry={onRetry}/>}
  </main>;
}
