import { ArrowLeftRight, Printer } from 'lucide-react';
import { Link } from 'react-router-dom';
import { AcademicTermSelector } from '../../components/scheduling/AcademicTermSelector.jsx';
import { ScheduleHeader } from '../../components/scheduling/ScheduleHeader.jsx';
import { WeeklyTimetableSkeleton } from '../../components/scheduling/WeeklyTimetableSkeleton.jsx';
import { ScheduleStatusIndicator } from '../../components/scheduling/ScheduleStatusIndicator.jsx';
import { Button } from '../../components/ui/button.jsx';
import { CalendarSyncPanel } from '../student-scheduling/CalendarSyncPanel.jsx';
import { NormalStudentSwapRequests } from '../../pages/StudentSwapRequestsPage.jsx';
import { NormalStudentTimetable } from './NormalStudentTimetable.jsx';

export function NormalStudentScheduleContent({
  profile, terms, termsStatus, termsError, retryTerms, selectedTermId, onTermChange,
  scheduleState, onRetry,
  callbackResult,
}) {
  const schedule = scheduleState.status === 'success' ? scheduleState.value : null;
  const term = terms.find(item => String(item._id) === selectedTermId);
  return (
    <main className="acl-student-schedule-print mx-auto w-full max-w-[1600px] space-y-5 px-4 pb-8 pt-5 text-[color:var(--guc-schedule-ink)] sm:px-6 lg:px-8">
      {schedule?.state === 'PROCESSED' && (
        <div className="acl-student-schedule-print-summary hidden print:block">
          <h1 className="text-2xl font-bold">University weekly schedule</h1>
          <p>{profile.fullName || 'Student'}{profile.studentNumber && ` · Student ID ${profile.studentNumber}`}</p>
          <p>{term?.academicYear} · {term?.season} · Processed schedule · Times in Africa/Cairo</p>
        </div>
      )}
      <ScheduleHeader
        context={<>
          <AcademicTermSelector terms={terms} value={selectedTermId} onChange={onTermChange} disabled={termsStatus !== 'success'} loading={termsStatus === 'loading'} />
          <ScheduleStatusIndicator state={schedule?.state} waiting={scheduleState.failureKind === 'unavailable' && scheduleState.status === 'error'} loading={termsStatus === 'loading' || scheduleState.status === 'loading'} />
        </>}
        actions={<>
          <Button type="button" variant="outline" className="h-11 gap-2 rounded-xl border-[color:var(--guc-schedule-line)] bg-card" disabled={schedule?.state !== 'PROCESSED'} onClick={() => window.print()}>
            <Printer className="size-4" aria-hidden="true" /> Print Schedule
          </Button>
          {selectedTermId && (
            <Button variant="outline" nativeButton={false}
              className="h-11 gap-2 rounded-xl border-[color:var(--guc-schedule-line)] bg-card text-[color:var(--guc-schedule-ink)]"
              render={<Link to={`/student/request-schedule-swap?termId=${encodeURIComponent(selectedTermId)}`} />}>
              <ArrowLeftRight className="size-4" aria-hidden="true" /> Request Swap
            </Button>
          )}
          <CalendarSyncPanel variant="header" termId={selectedTermId} schedule={schedule} callbackResult={callbackResult} />
        </>}
      />
      {termsStatus === 'loading' && <WeeklyTimetableSkeleton label="Loading academic terms…" />}
      {termsStatus === 'error' && <div className="space-y-2 print:hidden"><p role="alert">{termsError}</p><Button variant="outline" onClick={retryTerms}>Retry terms</Button></div>}
      {termsStatus === 'success' && !terms.length && <p>No academic terms are available yet.</p>}
      {termsStatus !== 'loading' && scheduleState.status === 'loading' && <WeeklyTimetableSkeleton />}
      {scheduleState.status === 'error' && (
        <div className="space-y-2 rounded-xl border border-[color:var(--guc-schedule-line)] bg-card p-5 print:hidden">
          <p role={scheduleState.failureKind === 'error' ? 'alert' : 'status'}>{scheduleState.error}</p>
          <Button variant="outline" onClick={onRetry}>Try again</Button>
        </div>
      )}
      {scheduleState.status === 'success' && !schedule && <p>No schedule is available for this term.</p>}
      <NormalStudentSwapRequests key={selectedTermId} termId={selectedTermId}>
        {requestsButton => schedule ? (
          <NormalStudentTimetable key={selectedTermId} schedule={schedule} toolbar={requestsButton} onRetry={onRetry} />
        ) : requestsButton && <div className="flex justify-end">{requestsButton}</div>}
      </NormalStudentSwapRequests>
    </main>
  );
}
